import { ConfigService } from "@nestjs/config";
import { connect } from "amqplib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { EventPublisherService } from "../../src/modules/events/event-publisher.service";
import { EventStores } from "../../src/modules/events/event-stores";
import { runTransaction } from "../../src/database/transaction-context";
import { MessageGuard } from "../../src/modules/events/security/message-guard";
import { MessageKeys } from "../../src/modules/events/security/message-keys";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { OutboxAbandonment } from "../../src/modules/events/outbox-abandonment";
import { signingKeyFiles } from "../support/message-keys";

const BROKER = process.env.TEST_RABBITMQ_URL ?? "amqp://guest:guest@127.0.0.1:58672";

describe("the publisher", () => {
    const prisma = new PrismaService();
    const keys = signingKeyFiles();
    const settings = { EVENT_SIGNING_KEY_FILE: keys.privateKey, EVENTS_ENABLED: true, EVENT_NAMESPACE: "service-test", EVENT_MAX_BYTES: 1024 * 1024, RABBITMQ_URL: BROKER, EVENT_EXCHANGE: "events-test", PUBLISH_INTERVAL_MS: 200, PUBLISH_BATCH_SIZE: 50, RESILIENTMQ_METRICS_ENABLED: true, OUTBOX_ORDER_RETRY_MS: 60_000, OUTBOX_ORDER_MAX_AGE_MS: 3_600_000 };
    const config = new ConfigService(settings);

    beforeAll(async () => {
        await prisma.onModuleInit();
    });

    afterAll(async () => {
        await prisma.onModuleDestroy();
    });

    const outbox = (values: ConfigService): EventOutbox => new EventOutbox(values, new MessageSigner(new MessageKeys(values)));

    const publisherOf = (values: ConfigService): EventPublisherService => new EventPublisherService(values, new EventStores(values, prisma), new OutboxAbandonment(values, outbox(values)));

    it("sends the facts of the outbox to the exchange with their routing key, once, signed", async () => {
        const connection = await connect(BROKER);
        const channel = await connection.createChannel();

        await channel.assertExchange("events-test", "topic", { durable: true });

        const { queue } = await channel.assertQueue("", { exclusive: true });

        await channel.bindQueue(queue, "events-test", "service-test.translation_canceled");
        await runTransaction(async () => {
            await outbox(config).record([{ name: "translation_canceled", body: { request: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", reference: "example-100001" } } }]);
        });

        const publisher = publisherOf(config);
        const received: { routingKey: string; body: Record<string, unknown>; messageId: string; type: string; headers: Record<string, unknown> }[] = [];

        await channel.consume(queue, (message) => {
            if (message) received.push({ routingKey: message.fields.routingKey, body: JSON.parse(message.content.toString()) as Record<string, unknown>, messageId: String(message.properties.messageId), type: String(message.properties.type), headers: message.properties.headers ?? {} });
        }, { noAck: true });
        await publisher.start();

        for (let wait = 0; wait < 50 && received.length === 0; wait++) await new Promise((resolve) => setTimeout(resolve, 200));

        await publisher.onApplicationShutdown();
        await connection.close();

        expect(received).toHaveLength(1);
        expect(received[0]).toMatchObject({ routingKey: "service-test.translation_canceled", body: { request: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e" } } });
        expect(received[0]!.body).toHaveProperty("uuid");
        expect(received[0]!.body).toHaveProperty("fired_at");
        expect(await prisma.resilientMqOutboxEvent.count({ where: { namespace: "service-test", status: "PENDING_PUBLICATION" } })).toBe(0);

        const guard = new MessageGuard(new ConfigService({ EVENT_SIGNATURE_CHECK: "require" }), new MessageKeys(new ConfigService({ EVENT_TRUSTED_KEYS_FILE: keys.trusted })));
        const delivered = { messageId: received[0]!.messageId, type: received[0]!.type, payload: received[0]!.body, properties: { headers: received[0]!.headers } };

        expect(() => guard.check(delivered)).not.toThrow();
        expect(guard.signerOf(delivered)?.name).toBe("example-signer");
    });

    it("counts a fact nobody listens to as published, instead of sending it again for ever", async () => {
        const unheard = new ConfigService({ ...settings, EVENT_NAMESPACE: "service-test-unheard" });

        await prisma.resilientMqOutboxEvent.deleteMany({ where: { namespace: "service-test-unheard" } });
        await runTransaction(async () => {
            await outbox(unheard).record([{ name: "translation_canceled", body: { request: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", reference: "example-100001" } } }]);
        });

        const publisher = publisherOf(unheard);
        const published = async (): Promise<number> => await prisma.resilientMqOutboxEvent.count({ where: { namespace: "service-test-unheard", status: "PUBLISHED" } });

        await publisher.start();

        for (let wait = 0; wait < 50 && await published() === 0; wait++) await new Promise((resolve) => setTimeout(resolve, 200));

        await publisher.onApplicationShutdown();

        expect(await published()).toBe(1);
        expect(await prisma.resilientMqOutboxEvent.count({ where: { namespace: "service-test-unheard", status: { not: "PUBLISHED" } } })).toBe(0);
    });

    it("gives up on an order no queue takes once it is past OUTBOX_ORDER_MAX_AGE_MS, and raises an alert", async () => {
        const namespace = "service-test-orders";
        const values = new ConfigService({ ...settings, EVENT_NAMESPACE: namespace, OUTBOX_ORDER_MAX_AGE_MS: 60_000 });
        const type = "another-service.example_order";
        const old = "2026-01-01T00:00:00.000Z";

        await prisma.resilientMqOutboxEvent.deleteMany({ where: { namespace } });
        await prisma.resilientMqOutboxEvent.create({
            data: { namespace, messageId: "4c3b2a19-8f7e-4d6c-9b5a-0e1f2a3b4c5d", type, routingKey: type, status: "PENDING_PUBLICATION", propertiesJson: { type, messageId: "4c3b2a19-8f7e-4d6c-9b5a-0e1f2a3b4c5d", contentType: "application/json" }, payloadJson: { uuid: "4c3b2a19-8f7e-4d6c-9b5a-0e1f2a3b4c5d", fired_at: old } },
        });

        const publisher = publisherOf(values);
        const abandoned = async (): Promise<number> => await prisma.resilientMqOutboxEvent.count({ where: { namespace, status: "ABANDONED" } });

        await publisher.start();

        for (let wait = 0; wait < 50 && await abandoned() === 0; wait++) await new Promise((resolve) => setTimeout(resolve, 200));

        await publisher.onApplicationShutdown();

        const notification = await prisma.resilientMqOutboxEvent.findFirstOrThrow({ where: { namespace, type: `${namespace}.notification_generated` } });

        expect(await abandoned()).toBe(1);
        expect(notification.payloadJson).toMatchObject({ notification: { kind: "order_undeliverable", severity: "error", details: { message_id: "4c3b2a19-8f7e-4d6c-9b5a-0e1f2a3b4c5d", order_type: type } } });
    });

    it("refuses to write an event larger than EVENT_MAX_BYTES", async () => {
        const small = new ConfigService({ EVENTS_ENABLED: true, EVENT_NAMESPACE: "service-test", EVENT_MAX_BYTES: 64 });

        await expect(runTransaction(async () => {
            await outbox(small).record([{ name: "translation_canceled", body: { request: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", reference: "a reference long enough for the test" } } }]);
        })).rejects.toThrow("over EVENT_MAX_BYTES");
    });

    it("writes nothing when events are turned off", async () => {
        const before = await prisma.resilientMqOutboxEvent.count();

        await outbox(new ConfigService({ EVENTS_ENABLED: false })).record([{ name: "translation_canceled", body: { request: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e" } } }]);

        expect(await prisma.resilientMqOutboxEvent.count()).toBe(before);
    });
});
