import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { MessageSigner } from "./security/message-signer";
import type { ServiceEvent } from "../../types/events/event.types";

/**
 * Writes the facts of the service to the outbox, in the same transaction as the
 * change they tell about: a fact is published if and only if its change was
 * saved. The `publisher` process sends them to the broker.
 *
 * The type of a message is `<EVENT_NAMESPACE>.<name>` and is also its routing
 * key. The body is the envelope (`uuid`, `fired_at`) followed by the domain
 * objects. `fired_at`, the key every consumer orders the events by, is the
 * clock of the database: `now()` of the transaction that writes the rows,
 * which PostgreSQL keeps the same for every statement of that transaction, so
 * the instant in the payload (which is signed) is the instant of the change
 * the event tells about. Nothing is written when `EVENTS_ENABLED` is false: the service then
 * works with its API alone.
 */
@Injectable()
export class EventOutbox {
    private readonly logger = new Logger(EventOutbox.name);

    public constructor(
        private readonly config: ConfigService,
        private readonly signer: MessageSigner,
    ) {}

    /**
     * Records facts.
     *
     * @param events - The facts, with their name and their domain objects.
     * @returns Resolves once they are in the outbox.
     */
    public async record(events: readonly ServiceEvent[]): Promise<void> {
        if (events.length === 0 || !this.config.getOrThrow<boolean>("EVENTS_ENABLED")) return;

        await runTransaction(async () => await this.write(events, await EventOutbox.now()));
    }

    /**
     * The instant of the transaction in progress, by the clock of the
     * database, to the millisecond. Raw SQL because Prisma cannot read the
     * clock of the database; `now()` is the start of the transaction, the same
     * for every statement of it, including the one that writes the rows.
     *
     * @returns The instant.
     */
    private static async now(): Promise<Date> {
        const [row] = await activeClient().$queryRaw<{ now: Date }[]>(Prisma.sql`SELECT date_trunc('milliseconds', now()) AS "now"`);

        return row!.now;
    }

    private async write(events: readonly ServiceEvent[], firedAt: Date): Promise<void> {
        const namespace = this.config.getOrThrow<string>("EVENT_NAMESPACE");
        const limit = this.config.getOrThrow<number>("EVENT_MAX_BYTES");
        const rows: Prisma.ResilientMqOutboxEventCreateManyInput[] = events.map((event) => {
            const uuid = randomUUID();
            const type = `${namespace}.${event.name}`;
            const payload = { uuid, fired_at: firedAt.toISOString(), ...event.body };
            const size = Buffer.byteLength(JSON.stringify(payload));

            if (size > limit) throw new Error(`The event ${type} takes ${size} bytes, over EVENT_MAX_BYTES (${limit})`);

            return {
                namespace,
                messageId: uuid,
                type,
                routingKey: type,
                status: "PENDING_PUBLICATION",
                propertiesJson: {
                    type,
                    messageId: uuid,
                    timestamp: firedAt.getTime(),
                    deliveryMode: 2,
                    contentType: "application/json",
                    headers: { type, content_type: "application/json", ...this.signer.headersFor({ type, messageId: uuid, payload }) },
                },
                payloadJson: payload as Prisma.InputJsonValue,
                createdAt: firedAt,
            };
        });

        await activeClient().resilientMqOutboxEvent.createMany({ data: rows });
        this.logger.debug(`Recorded ${rows.length} events`);
    }
}
