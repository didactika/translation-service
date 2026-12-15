import { Injectable } from "@nestjs/common";
import { EngineCallStatus, Prisma, RequestStatus, TargetStatus, type Request } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EventOutbox } from "../events/event-outbox";
import type { FailureBody, RequestReferenceBody, TargetOutcomeBody } from "../../types/events/event.types";

/** The statuses of a request that is still being worked on. */
export const ACTIVE_STATUSES: readonly RequestStatus[] = [RequestStatus.QUEUED, RequestStatus.PLANNING, RequestStatus.TRANSLATING];

/** The statuses of a target language that is still being worked on. */
export const OPEN_TARGET_STATUSES: readonly TargetStatus[] = [TargetStatus.PENDING, TargetStatus.TRANSLATING, TargetStatus.ASSEMBLING];

/**
 * The only place that moves a request, or one of its target languages, from
 * one status to another. Every move is conditional on the status the caller
 * saw and runs in the transaction of the caller, so that a status, the events
 * it publishes and the jobs it queues are written together or not at all.
 *
 * A request ends with exactly one of `translation_request_completed`,
 * `translation_failed` without a target language, or `translation_canceled`.
 * Its content is forgotten when it ends; only the results stay.
 */
@Injectable()
export class RequestLedger {
    public constructor(private readonly outbox: EventOutbox) {}

    /**
     * What an event says of a request.
     *
     * @param request - The request.
     * @returns Its `uuid` and, when it has one, its `reference`.
     */
    public static referenceOf(request: Pick<Request, "uuid" | "reference">): RequestReferenceBody {
        return { uuid: request.uuid, ...(request.reference ? { reference: request.reference } : {}) };
    }

    /**
     * Moves a request to a status, only if it is in one of the statuses given.
     *
     * @param uuid - The request.
     * @param from - The statuses it may be in.
     * @param to - The status it moves to.
     * @param data - Other columns to write with the move.
     * @param reason - Why, kept in the history.
     * @returns The request after the move, or `null` when it was not in any of `from`.
     */
    public async move(uuid: string, from: readonly RequestStatus[], to: RequestStatus, data: Prisma.RequestUpdateInput = {}, reason?: string): Promise<Request | null> {
        return await runTransaction(async () => {
            const step = { status: to.toLowerCase(), ...(reason ? { reason } : {}) };
            // Raw SQL so that the step is appended to the history in the same statement that checks the status; Prisma cannot append to a JSON array.
            const moved = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "translation"."request"
                SET "status" = ${to}::"translation"."RequestStatus",
                    "history" = "history" || jsonb_build_array(${JSON.stringify(step)}::jsonb || jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                    "updated_at" = now()
                WHERE "uuid" = ${uuid}::uuid
                  AND "status" IN (${Prisma.join(from.map((status) => Prisma.sql`${status}::"translation"."RequestStatus"`))})`);

            if (moved === 0) return null;

            return await activeClient().request.update({ where: { uuid }, data });
        });
    }

    /**
     * Fails a whole request that is still being worked on, with every target
     * language still open, and publishes `translation_failed` without a target.
     *
     * @param uuid - The request.
     * @param failure - Why, as the event tells it.
     * @returns Whether the request was still being worked on.
     */
    public async fail(uuid: string, failure: FailureBody): Promise<boolean> {
        return await runTransaction(async () => {
            const failed = await this.move(uuid, ACTIVE_STATUSES, RequestStatus.FAILED, {
                failure: failure as unknown as Prisma.InputJsonValue,
                content: Prisma.DbNull,
                finishedAt: new Date(),
            }, failure.reason_code);

            if (!failed) return false;

            await activeClient().target.updateMany({
                where: { requestUuid: uuid, status: { in: [...OPEN_TARGET_STATUSES] } },
                data: { status: TargetStatus.FAILED, failure: failure as unknown as Prisma.InputJsonValue, finishedAt: new Date() },
            });
            await activeClient().engineCall.updateMany({ where: { status: EngineCallStatus.retrying, ...EngineCallKeys.of(uuid) }, data: { status: EngineCallStatus.failed } });
            await activeClient().block.deleteMany({ where: { requestUuid: uuid } });
            await this.outbox.record([{ name: "translation_failed", body: { request: RequestLedger.referenceOf(failed), failure } }]);

            return true;
        });
    }

    /**
     * Fails one target language that is still open, publishes
     * `translation_failed` for it and closes the request if it was the last open one.
     *
     * @param request - The request.
     * @param language - The target language.
     * @param failure - Why.
     * @returns Whether the target was still open.
     */
    public async failTarget(request: Pick<Request, "uuid" | "reference">, language: string, failure: FailureBody): Promise<boolean> {
        return await runTransaction(async () => {
            const { count } = await activeClient().target.updateMany({
                where: { requestUuid: request.uuid, language, status: { in: [...OPEN_TARGET_STATUSES] } },
                data: { status: TargetStatus.FAILED, failure: failure as unknown as Prisma.InputJsonValue, finishedAt: new Date() },
            });

            if (count === 0) return false;

            await activeClient().engineCall.updateMany({ where: { status: EngineCallStatus.retrying, ...EngineCallKeys.of(request.uuid, language) }, data: { status: EngineCallStatus.failed } });
            await activeClient().block.deleteMany({ where: { requestUuid: request.uuid, language } });
            await this.outbox.record([{ name: "translation_failed", body: { request: RequestLedger.referenceOf(request), target_language: language, failure } }]);
            await this.closeIfDone(request.uuid);

            return true;
        });
    }

    /**
     * Closes a request once none of its target languages is open: `completed`
     * when at least one is done, `failed` otherwise, and publishes
     * `translation_request_completed`. The row of the request is locked first,
     * so that two languages finishing at once do not both miss the close.
     *
     * @param uuid - The request.
     * @returns Whether the request was closed now.
     */
    public async closeIfDone(uuid: string): Promise<boolean> {
        return await runTransaction(async () => {
            // Raw SQL to lock the row; Prisma has no SELECT ... FOR UPDATE.
            await activeClient().$executeRaw(Prisma.sql`SELECT 1 FROM "translation"."request" WHERE "uuid" = ${uuid}::uuid FOR UPDATE`);

            const targets = await activeClient().target.findMany({ where: { requestUuid: uuid }, orderBy: { language: "asc" } });

            if (targets.length === 0 || targets.some((target) => (OPEN_TARGET_STATUSES as TargetStatus[]).includes(target.status))) return false;

            const done = targets.some((target) => target.status === TargetStatus.DONE);
            const closed = await this.move(uuid, [RequestStatus.TRANSLATING], done ? RequestStatus.COMPLETED : RequestStatus.FAILED, { content: Prisma.DbNull, finishedAt: new Date() });

            if (!closed) return false;

            const outcomes: TargetOutcomeBody[] = targets.map((target) => ({
                language: target.language,
                status: target.status === TargetStatus.DONE ? "done" : "failed",
                ...(target.status === TargetStatus.DONE ? {} : { reason_code: (target.failure as { reason_code?: string } | null)?.reason_code ?? "canceled" }),
            }));

            await this.outbox.record([{ name: "translation_request_completed", body: { request: RequestLedger.referenceOf(closed), status: done ? "completed" : "failed", targets: outcomes } }]);

            return true;
        });
    }

    /**
     * Cancels a request whatever its status, and erases what is left of it: its
     * content, its blocks and its results. A request already canceled stays as it is.
     *
     * @param uuid - The request.
     * @returns The request after the cancellation, or `null` when it was already canceled.
     */
    public async cancel(uuid: string): Promise<Request | null> {
        return await runTransaction(async () => {
            const canceled = await this.move(uuid, [...ACTIVE_STATUSES, RequestStatus.COMPLETED, RequestStatus.FAILED], RequestStatus.CANCELED, {
                content: Prisma.DbNull,
                finishedAt: new Date(),
            }, "canceled");

            if (!canceled) return null;

            await activeClient().target.updateMany({ where: { requestUuid: uuid, status: { in: [...OPEN_TARGET_STATUSES] } }, data: { status: TargetStatus.CANCELED, finishedAt: new Date() } });
            await activeClient().engineCall.updateMany({ where: { status: EngineCallStatus.retrying, ...EngineCallKeys.of(uuid) }, data: { status: EngineCallStatus.failed } });
            await activeClient().block.deleteMany({ where: { requestUuid: uuid } });
            await activeClient().result.deleteMany({ where: { requestUuid: uuid } });
            await this.outbox.record([{ name: "translation_canceled", body: { request: RequestLedger.referenceOf(canceled) } }]);

            return canceled;
        });
    }
}
