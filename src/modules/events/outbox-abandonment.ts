import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { PublishTransitionRequest } from "@resilientmq/core";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EventOutbox } from "./event-outbox";

/** The status of an order of the outbox given up on: no claim of the messaging library reads it again. */
export const ABANDONED_STATUS = "ABANDONED";

/** The status the messaging library gives a message of the outbox while one replica publishes it. */
const CLAIMED_STATUS = "PUBLISHING";

/**
 * Gives up on an order of the outbox that no queue has taken for
 * `OUTBOX_ORDER_MAX_AGE_MS`: the row is set aside as `ABANDONED`, only while
 * the publisher that tried it still holds its claim (the same fencing token
 * the messaging library checks), and `notification_generated`
 * (`order_undeliverable`) is raised in the same transaction. Retention deletes
 * the row with the published ones.
 */
@Injectable()
export class OutboxAbandonment {
    private readonly logger = new Logger(OutboxAbandonment.name);

    public constructor(
        private readonly config: ConfigService,
        private readonly outbox: EventOutbox,
    ) {}

    /**
     * Sets an order aside and raises the alert.
     *
     * @param request - The publication that came back, with its claim.
     * @returns Whether the claim still held and the order was set aside.
     */
    public async abandon(request: PublishTransitionRequest): Promise<boolean> {
        const namespace = this.config.getOrThrow<string>("EVENT_NAMESPACE");

        return await runTransaction(async () => {
            const { count } = await activeClient().resilientMqOutboxEvent.updateMany({
                where: { namespace, messageId: request.event.messageId, status: CLAIMED_STATUS, serviceId: request.serviceId, instanceId: request.instanceId, fencingToken: String(request.fencingToken) },
                data: {
                    status: ABANDONED_STATUS,
                    serviceId: null,
                    instanceId: null,
                    fencingToken: null,
                    leaseExpiresAt: null,
                    nextAttemptAt: null,
                    errorName: request.error?.name ?? null,
                    errorMessage: request.error?.message ?? null,
                    updatedAt: new Date(request.now),
                },
            });

            if (count === 0) return false;

            await this.outbox.record([{
                name: "notification_generated",
                body: {
                    notification: {
                        kind: "order_undeliverable",
                        severity: "error",
                        details_version: 1,
                        details: { message_id: request.event.messageId, order_type: request.event.type ?? null, reason: request.error?.message ?? "no queue is bound to its routing key" },
                    },
                },
            }]);
            this.logger.error(`Gave up on the order ${request.event.type ?? "(no type)"} ${request.event.messageId}: no queue took it within OUTBOX_ORDER_MAX_AGE_MS`);

            return true;
        });
    }
}
