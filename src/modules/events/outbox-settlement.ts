import type { DistributedPublisherEventStore, EventMessage, PublishTransitionRequest } from "@resilientmq/core";
import type { OutboxSettlementOptions } from "../../types/events/outbox-settlement.types";

/**
 * The error the messaging library gives for a message the broker returned,
 * whole: `[AMQP] Message <id> was returned as unroutable`. The library offers
 * no error class of its own for it, so its sentence is matched exactly, and a
 * test builds the error with the library itself so that a change of its
 * wording fails there instead of here.
 */
const UNROUTABLE = /^\[AMQP\] Message \S+ was returned as unroutable$/;

/**
 * Settles the messages the broker returns for having no queue bound to their
 * routing key. The messaging library publishes every message as mandatory and
 * reports such a return as a failure it tries again every few seconds, for
 * ever, ahead of the messages that were never tried: a fact nobody listens to
 * would hold the whole outbox back.
 *
 * A fact of the service (`<namespace>.<name>`) is published whether or not
 * anybody listens, so one that comes back is settled as published. An order to
 * another service is different: its receiver has to take it, so it stays in
 * the outbox and is tried again every `orderRetryMs`, until it is
 * `orderMaxAgeMs` old; then it is set aside (`ABANDONED`) and an alert is
 * raised, instead of being tried for ever.
 */
export class OutboxSettlement {
    /**
     * The store, settling what the broker returns.
     *
     * @param store - The outbox store of the connector.
     * @param options - The namespace of the service, the wait and the maximum age of its orders, and how an order is given up on.
     * @returns A store that behaves as `store` in everything else.
     */
    public static over<T extends DistributedPublisherEventStore>(store: T, options: OutboxSettlementOptions): T {
        const settled = Object.create(store) as T;

        settled.releasePublishEvent = async (request: PublishTransitionRequest): Promise<boolean> => {
            if (!request.error || !OutboxSettlement.isUnroutable(request.error)) return await store.releasePublishEvent(request);

            if (OutboxSettlement.isFact(request.event.type, options.namespace)) {
                const { error: _error, nextAttemptAt: _nextAttemptAt, ...published } = request;

                return await store.completePublishedEvent(published);
            }

            const recordedAt = OutboxSettlement.recordedAt(request.event);

            if (recordedAt !== null && request.now - recordedAt >= options.orderMaxAgeMs) return await options.abandon(request);

            return await store.releasePublishEvent({ ...request, nextAttemptAt: request.now + options.orderRetryMs });
        };

        return settled;
    }

    /**
     * Whether an error is the one the messaging library gives for a message
     * the broker returned.
     *
     * @param error - The error of the publication.
     * @returns Whether the message was returned as unroutable.
     */
    public static isUnroutable(error: Error): boolean {
        return UNROUTABLE.test(error.message);
    }

    /**
     * When a message was recorded: the `fired_at` of its envelope or, without
     * one, the timestamp of its properties.
     *
     * @param event - The message.
     * @returns Milliseconds since the epoch, or null when the message does not say.
     */
    private static recordedAt(event: EventMessage): number | null {
        const firedAt = (event.payload as { fired_at?: unknown } | null)?.fired_at;
        const parsed = typeof firedAt === "string" ? Date.parse(firedAt) : Number.NaN;

        if (Number.isFinite(parsed)) return parsed;

        const timestamp = event.properties?.timestamp;

        return typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp : null;
    }

    /**
     * Whether a message is a fact of the service and not an order to another.
     *
     * @param type - The routing key of the message.
     * @param namespace - The namespace of the service.
     * @returns `true` for `<namespace>.<name>`.
     */
    private static isFact(type: string | undefined, namespace: string): boolean {
        return typeof type === "string" && type.startsWith(`${namespace}.`);
    }
}
