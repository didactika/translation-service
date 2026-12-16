import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { connect, type Channel, type ChannelModel } from "amqplib";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventStores } from "../../src/modules/events/event-stores";
import { MessageGuard } from "../../src/modules/events/security/message-guard";
import { MessageKeys } from "../../src/modules/events/security/message-keys";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { OrderSubscriberService } from "../../src/modules/orders/order-subscriber.service";
import { signingKeyFiles } from "../support/message-keys";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, resetDatabase } from "../support/test-application";

const BROKER = process.env.TEST_RABBITMQ_URL ?? "amqp://guest:guest@127.0.0.1:58672";
const EXCHANGE = "events-signatures-test";
const TYPE = "translation.translate_content";

describe("the signatures of the orders", () => {
    const trustedSender = signingKeyFiles(["translation.*"]);
    const otherSender = signingKeyFiles(["another-service.*"]);
    const strangerSender = signingKeyFiles();
    let app: NestFastifyApplication;
    let subscriber: OrderSubscriberService;
    let connection: ChannelModel;
    let channel: Channel;
    let queue: string;

    const signerOf = (privateKey: string) => new MessageSigner(new MessageKeys(new ConfigService({ EVENT_SIGNING_KEY_FILE: privateKey })));
    const order = (requestUuid: string) => ({ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: requestUuid }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });
    const publish = (payload: Record<string, unknown>, messageId: string, headers: object): void => {
        channel.publish(EXCHANGE, TYPE, Buffer.from(JSON.stringify(payload)), { type: TYPE, messageId, contentType: "application/json", persistent: true, headers });
    };

    beforeAll(async () => {
        const folder = mkdtempSync(join(tmpdir(), "trusted-keys-"));
        const trusted = join(folder, "trusted.json");
        const entries = [trustedSender.trusted, otherSender.trusted].flatMap((file) => (JSON.parse(readFileSync(file, "utf8")) as { keys: unknown[] }).keys);

        writeFileSync(trusted, JSON.stringify({ keys: entries }));
        app = await createTestApplication();
        await resetDatabase(app);
        queue = `translation.orders.signatures-${randomUUID().slice(0, 8)}`;

        const config = new ConfigService({
            RABBITMQ_URL: BROKER,
            EVENT_EXCHANGE: EXCHANGE,
            EVENT_NAMESPACE: "translation",
            EVENTS_ENABLED: true,
            EVENT_MAX_BYTES: 1024 * 1024,
            EVENT_SIGNATURE_CHECK: "require",
            EVENT_TRUSTED_KEYS_FILE: trusted,
            ORDER_QUEUE: queue,
            ORDER_RETRY_QUEUE: `${queue}-retry`,
            ORDER_DEAD_LETTER_QUEUE: `${queue}-dead`,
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
        for (const name of [queue, `${queue}-retry`, `${queue}-dead`]) await channel.deleteQueue(name);
        await connection.close();
        await app.close();
    });

    it("takes only an order signed by a key trusted for its type, unchanged, and acknowledges every other without retrying it", async () => {
        const prisma = app.get(PrismaService);
        const trusted = signerOf(trustedSender.privateKey);
        const accepted = order("7a7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a80");
        const rejected: { payload: Record<string, unknown>; messageId: string; headers: object }[] = [];

        publish(accepted, accepted.uuid, trusted.headersFor({ type: TYPE, messageId: accepted.uuid, payload: accepted }));

        const unsigned = order("7b7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a81");
        const altered = order("7c7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a82");
        const stranger = order("7d7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a83");
        const wrongType = order("7e7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a84");
        const replayed = order("7f7a1c94-5b2d-4f86-9a0e-6c4b8d2f1a85");

        rejected.push({ payload: unsigned, messageId: unsigned.uuid, headers: {} });
        rejected.push({ payload: { ...altered, target_languages: ["fr"] }, messageId: altered.uuid, headers: trusted.headersFor({ type: TYPE, messageId: altered.uuid, payload: altered }) });
        rejected.push({ payload: stranger, messageId: stranger.uuid, headers: signerOf(strangerSender.privateKey).headersFor({ type: TYPE, messageId: stranger.uuid, payload: stranger }) });
        rejected.push({ payload: wrongType, messageId: wrongType.uuid, headers: signerOf(otherSender.privateKey).headersFor({ type: TYPE, messageId: wrongType.uuid, payload: wrongType }) });
        rejected.push({ payload: replayed, messageId: randomUUID(), headers: trusted.headersFor({ type: TYPE, messageId: replayed.uuid, payload: replayed }) });

        for (const one of rejected) publish(one.payload, one.messageId, one.headers);

        for (let wait = 0; wait < 100; wait++) {
            await drainQueue(app, [ProcessType.ORDER_INTAKE]);

            const empty = (await channel.checkQueue(queue)).messageCount === 0 && (await channel.checkQueue(`${queue}-retry`)).messageCount === 0;

            if (empty && (await prisma.request.count()) >= 1) break;

            await new Promise((resolve) => setTimeout(resolve, 100));
        }

        await new Promise((resolve) => setTimeout(resolve, 500));
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        expect((await prisma.request.findMany({ select: { uuid: true } })).map((one) => one.uuid)).toEqual([accepted.request.uuid]);
        expect((await channel.checkQueue(`${queue}-dead`)).messageCount).toBe(0);
        expect((await channel.checkQueue(`${queue}-retry`)).messageCount).toBe(0);
    });
});
