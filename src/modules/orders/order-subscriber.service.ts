import { Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { IgnoredEventError, ResilientConsumer, type EventMessage, type EventProcessConfig } from "@resilientmq/core";
import { EventStores } from "../events/event-stores";
import { MessageGuard } from "../events/security/message-guard";
import ResilientMqLoggingAdapter from "../events/resilient-mq-logging.adapter";
import { CancelTranslationOrderSchema, TranslateContentOrderSchema } from "../requests/request.schemas";
import StorableTextUtils from "../../shared/utils/storable-text.utils";
import { OrderIntake } from "./order-intake";
import { StorableInbox } from "./storable-inbox";
import type { z } from "zod";
import type { CheckedOrderIntakeDetails } from "../../types/orders/order-intake.types";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";

/** The orders the service takes, by name; the type of each is `<EVENT_NAMESPACE>.<name>`. */
export const ORDER_NAMES = ["translate_content", "cancel_translation"] as const;

/**
 * Reads the orders `translate_content` and `cancel_translation` from
 * `ORDER_QUEUE`, bound to `EVENT_EXCHANGE` with one exact routing key per order.
 * Each order is validated against its schema and stored through the inbox, so
 * a repeated delivery does nothing twice. An order that does not validate is
 * acknowledged and logged, never retried: it would fail the same way again.
 * An order whose storage fails goes to `ORDER_RETRY_QUEUE` and, after
 * `ORDER_MAX_ATTEMPTS`, to `ORDER_DEAD_LETTER_QUEUE`; unset, they are
 * `<ORDER_QUEUE>.retry` and `<ORDER_QUEUE>.dead`.
 */
@Injectable()
export class OrderSubscriberService implements OnApplicationShutdown {
    private readonly logger = new Logger(OrderSubscriberService.name);

    private consumer: ResilientConsumer | null = null;

    public constructor(
        private readonly config: ConfigService,
        private readonly stores: EventStores,
        private readonly guard: MessageGuard,
        private readonly intake: OrderIntake,
    ) {}

    /**
     * Starts consuming.
     */
    public async start(): Promise<void> {
        if (this.consumer) return;

        ResilientMqLoggingAdapter.configure();

        const stores = await this.stores.load();
        const url = new URL(this.config.getOrThrow<string>("RABBITMQ_URL"));
        const namespace = this.config.getOrThrow<string>("EVENT_NAMESPACE");
        const exchange = this.config.getOrThrow<string>("EVENT_EXCHANGE");
        const queue = this.config.getOrThrow<string>("ORDER_QUEUE");
        const consumer = new ResilientConsumer({
            connection: {
                protocol: url.protocol.replace(":", "") as "amqp" | "amqps",
                hostname: url.hostname,
                port: Number(url.port || (url.protocol === "amqps:" ? 5671 : 5672)),
                username: decodeURIComponent(url.username),
                password: decodeURIComponent(url.password),
                vhost: decodeURIComponent(url.pathname.replace(/^\//, "")) || "/",
            },
            consumeQueue: {
                queue,
                options: { durable: true, autoDelete: false },
                exchanges: ORDER_NAMES.map((name) => ({ name: exchange, type: "topic" as const, routingKey: `${namespace}.${name}`, options: { durable: true } })),
            },
            retryQueue: {
                queue: this.config.get<string>("ORDER_RETRY_QUEUE") ?? `${queue}.retry`,
                options: { durable: true },
                ttlMs: this.config.getOrThrow<number>("ORDER_RETRY_DELAY_MS"),
                maxAttempts: this.config.getOrThrow<number>("ORDER_MAX_ATTEMPTS"),
            },
            deadLetterQueue: { queue: this.config.get<string>("ORDER_DEAD_LETTER_QUEUE") ?? `${queue}.dead`, options: { durable: true } },
            prefetch: this.config.getOrThrow<number>("ORDER_PREFETCH"),
            processingTimeoutMs: 60_000,
            shutdownTimeoutMs: 15_000,
            ignoreUnknownEvents: true,
            middleware: [this.guard.middleware({})],
            ...stores.consumerOptions,
            store: StorableInbox.over(stores.consumerOptions.store),
            eventsToProcess: this.handlers(namespace),
        });

        await consumer.start();

        this.consumer = consumer;
        this.logger.log(`Taking orders from ${queue} on the exchange ${exchange}`);
    }

    /**
     * Stops consuming, letting the orders in progress finish.
     */
    public async onApplicationShutdown(): Promise<void> {
        const consumer = this.consumer;

        this.consumer = null;

        if (consumer) await consumer.stop();

        await this.stores.flushMetrics();
    }

    /**
     * The handler of each order.
     *
     * @param namespace - The namespace of the orders.
     * @returns One handler per order.
     */
    public handlers(namespace: string): EventProcessConfig[] {
        return [
            {
                type: `${namespace}.translate_content`,
                handler: async (event: EventMessage) => {
                    await this.take("translate_content", this.parse(TranslateContentOrderSchema, event));
                },
            },
            {
                type: `${namespace}.cancel_translation`,
                handler: async (event: EventMessage) => {
                    await this.take("cancel_translation", this.parse(CancelTranslationOrderSchema, event));
                },
            },
        ];
    }

    /**
     * Records a valid order for the worker, which applies it with others in a
     * batch. The message is acknowledged once the order is stored.
     *
     * An order that holds a character the database cannot store (NUL, half of
     * a surrogate pair) is recorded as a copy with those characters replaced
     * by U+FFFD and with its problem, so that the worker fails its request at
     * once with `content_invalid` and publishes `translation_failed`. Stored
     * as it came, it would make the statement that records the whole batch of
     * the subscriber fail, and every order of that batch with it.
     *
     * @param name - The order.
     * @param order - The order, validated.
     */
    private async take(name: OrderIntakeDetails["name"], order: { uuid: string }): Promise<void> {
        await this.intake.accept(OrderSubscriberService.recordOf(name, order as unknown as Record<string, unknown>));
    }

    /**
     * What is recorded of an order.
     *
     * @param name - The order.
     * @param order - The order, validated.
     * @returns The record, with the problem of an order that cannot be stored as it came.
     */
    public static recordOf(name: OrderIntakeDetails["name"], order: Record<string, unknown>): CheckedOrderIntakeDetails {
        const orderUuid = String(order.uuid);

        if (StorableTextUtils.isStorable(order)) return { orderUuid, name, order };

        return {
            orderUuid,
            name,
            order: StorableTextUtils.sanitize(order),
            problem: { reason_code: "content_invalid", message: "The content holds a character that cannot be stored: NUL (U+0000) or half of a surrogate pair.", retryable: false, attempts: 0 },
        };
    }

    private parse<T extends z.ZodType>(schema: T, event: EventMessage): z.infer<T> {
        const parsed = schema.safeParse(event.payload);

        if (parsed.success) return parsed.data;

        const problem = parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");

        this.logger.warn(`Ignored the order ${event.type ?? "(no type)"} ${event.messageId}: ${problem}`);

        throw new IgnoredEventError(`The order does not follow its schema: ${problem}`);
    }
}
