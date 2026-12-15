import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { connect, type Channel, type ChannelModel } from "amqplib";
import { ProcessType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventStores } from "../../src/modules/events/event-stores";
import { MessageGuard } from "../../src/modules/events/security/message-guard";
import { MessageKeys } from "../../src/modules/events/security/message-keys";
import { OrderSubscriberService } from "../../src/modules/orders/order-subscriber.service";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase } from "../support/test-application";

const BROKER = process.env.TEST_RABBITMQ_URL ?? "amqp://guest:guest@127.0.0.1:58672";
const EXCHANGE = "events-orders-test";
const NAMESPACE = "translation";

describe("the orders", () => {
    let app: NestFastifyApplication;
    let subscriber: OrderSubscriberService;
    let connection: ChannelModel;
    let channel: Channel;
    let queue: string;

    const send = (name: string, payload: Record<string, unknown>): void => {
        const type = `${NAMESPACE}.${name}`;

        channel.publish(EXCHANGE, type, Buffer.from(JSON.stringify(payload)), { type, messageId: String(payload.uuid ?? randomUUID()), contentType: "application/json", persistent: true });
    };

    const until = async (check: () => Promise<boolean>): Promise<void> => {
        for (let wait = 0; wait < 100; wait++) {
            if (await check()) return;

            await new Promise((resolve) => setTimeout(resolve, 100));
        }

        throw new Error("The condition was not met in time");
    };

    const applied = async (check: () => Promise<boolean>): Promise<void> => await until(async () => {
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        return await check();
    });

    const order = (requestUuid: string, content: Record<string, unknown> = { type: "texts", items: ["Hola"] }) => ({
        uuid: randomUUID(),
        fired_at: new Date().toISOString(),
        request: { uuid: requestUuid, reference: "batch-2026-12/item-0042", priority: "high" },
        source_language: "es",
        target_languages: ["en", "fr"],
        content,
    });

    beforeAll(async () => {
        app = await createTestApplication();
        queue = `translation.orders.test-${randomUUID().slice(0, 8)}`;

        const config = new ConfigService({
            ...Object.fromEntries(["MAX_UNITS", "MAX_CHARACTERS", "MAX_TARGETS", "UNIT_MAX_CHARACTERS"].map((name) => [name, app.get(ConfigService).getOrThrow(name)])),
            RABBITMQ_URL: BROKER,
            EVENT_EXCHANGE: EXCHANGE,
            EVENT_NAMESPACE: NAMESPACE,
            EVENTS_ENABLED: true,
            EVENT_MAX_BYTES: 1024 * 1024,
            ORDER_QUEUE: queue,
            ORDER_RETRY_QUEUE: `${queue}-retry-queue`,
            ORDER_DEAD_LETTER_QUEUE: `${queue}-dead-letter-queue`,
            ORDER_PREFETCH: 4,
            ORDER_MAX_ATTEMPTS: 3,
            ORDER_RETRY_DELAY_MS: 200,
            RESILIENTMQ_METRICS_ENABLED: false,
        });

        subscriber = new OrderSubscriberService(config, new EventStores(config, app.get(PrismaService)), new MessageGuard(config, new MessageKeys(config)), new OrderIntake(app.get(PrismaService)));
        await subscriber.start();
        connection = await connect(BROKER);
        channel = await connection.createChannel();
    });

    afterAll(async () => {
        await subscriber.onApplicationShutdown();
        await channel.deleteQueue(queue);
        await channel.deleteQueue(`${queue}-retry-queue`);
        await channel.deleteQueue(`${queue}-dead-letter-queue`);
        await connection.close();
        await app.close();
    });

    beforeEach(async () => {
        await resetDatabase(app);
    });

    afterEach(async () => {
        await until(async () => (await channel.checkQueue(queue)).messageCount === 0 && (await channel.checkQueue(`${queue}-retry-queue`)).messageCount === 0);
        await new Promise((resolve) => setTimeout(resolve, 500));
    });

    it("stores a translate_content order as a request and queues its plan, once however often it arrives", async () => {
        const requestUuid = randomUUID();
        const message = order(requestUuid);
        const prisma = app.get(PrismaService);

        send("translate_content", message);
        send("translate_content", message);
        send("translate_content", { ...message, uuid: randomUUID() });
        await until(async () => (await prisma.resilientMqInboxEvent.count({ where: { status: "DONE" } })) === 2);
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        const request = await prisma.request.findUniqueOrThrow({ where: { uuid: requestUuid } });

        expect(request).toMatchObject({ source: "order", owner: "order", priority: "high", reference: "batch-2026-12/item-0042", status: "QUEUED", sourceLanguage: "es", kind: "texts", unitCount: 1 });
        expect(await prisma.target.count({ where: { requestUuid } })).toBe(2);
        expect(await prisma.processQueue.count({ where: { type: "TRANSLATION_PLAN" } })).toBe(1);
        expect((await prisma.processQueue.findFirstOrThrow({ where: { type: "TRANSLATION_PLAN" } })).priority).toBe(50);
    });

    it("cancels a request whichever order arrives first", async () => {
        const prisma = app.get(PrismaService);
        const first = randomUUID();
        const second = randomUUID();

        send("translate_content", order(first));
        await applied(async () => (await prisma.request.count({ where: { uuid: first } })) === 1);
        send("cancel_translation", { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: first } });
        send("cancel_translation", { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: second } });
        await applied(async () => (await prisma.request.count({ where: { status: "CANCELED" } })) === 2);
        send("translate_content", order(second));
        await until(async () => (await prisma.resilientMqInboxEvent.count({ where: { status: "DONE" } })) === 4);
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        expect((await prisma.request.findUniqueOrThrow({ where: { uuid: second } })).status).toBe("CANCELED");
        expect((await outboxEvents(app)).map((event) => event.name).sort()).toEqual(["translation_canceled", "translation_canceled"]);
    });

    it("fails an order over the limits and tells it with an event", async () => {
        const prisma = app.get(PrismaService);
        const requestUuid = randomUUID();

        send("translate_content", order(requestUuid, { type: "texts", items: ["x".repeat(20_001)] }));
        await applied(async () => (await prisma.request.count({ where: { uuid: requestUuid } })) === 1);

        const events = await outboxEvents(app);

        expect(events).toEqual([expect.objectContaining({ name: "translation_failed", payload: expect.objectContaining({ request: { uuid: requestUuid, reference: "batch-2026-12/item-0042" }, failure: expect.objectContaining({ reason_code: "content_too_large", attempts: 0 }) }) })]);
        expect(await prisma.processQueue.count({ where: { type: "TRANSLATION_PLAN" } })).toBe(0);
    });

    it("acknowledges and ignores an order that does not follow its schema", async () => {
        const prisma = app.get(PrismaService);

        send("translate_content", { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: "not-a-uuid" }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });
        send("translate_content", order(randomUUID()));
        await applied(async () => (await prisma.request.count()) === 1);
        await new Promise((resolve) => setTimeout(resolve, 300));

        const dead = await channel.checkQueue(`${queue}-dead-letter-queue`);

        expect(await prisma.request.count()).toBe(1);
        expect(dead.messageCount).toBe(0);
    });
});
