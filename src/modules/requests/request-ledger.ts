import { Injectable } from "@nestjs/common";
import { BlockStatus, EngineCallStatus, Prisma, ProcessType, RequestStatus, TargetStatus, WaitingFor, type Request, type Target } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import type { FailureBody, RequestOutcome, RequestReferenceBody, TargetOutcomeBody } from "../../types/events/event.types";

/** The statuses of a request that is still being worked on. */
export const ACTIVE_STATUSES: readonly RequestStatus[] = [RequestStatus.QUEUED, RequestStatus.PLANNING, RequestStatus.TRANSLATING];

/** The statuses a request ends in. */
export const CLOSED_STATUSES: readonly RequestStatus[] = [RequestStatus.COMPLETED, RequestStatus.PARTIALLY_COMPLETED, RequestStatus.FAILED, RequestStatus.CANCELED];

/** The statuses of a target language that is still being worked on. */
export const OPEN_TARGET_STATUSES: readonly TargetStatus[] = [TargetStatus.PENDING, TargetStatus.TRANSLATING, TargetStatus.ASSEMBLING];

/** The statuses of a block that has not been translated and may still be. */
const OPEN_BLOCK_STATUSES: readonly BlockStatus[] = [BlockStatus.PENDING, BlockStatus.TRANSLATING];

/** The calls to the engine that may still be asked for or are in flight. */
const OPEN_CALL_STATUSES: readonly EngineCallStatus[] = [EngineCallStatus.started, EngineCallStatus.retrying];

/**
 * The only place that moves a request, or one of its target languages, from
 * one status to another. Every move is conditional on the status the caller
 * saw and runs in the transaction of the caller, so that a status, the events
 * it publishes and the jobs it queues are written together or not at all.
 *
 * Every transaction that writes to a request, its target languages or its
 * blocks takes the row of the request first ({@link lock}), so that two of
 * them always lock in the same order and never wait for each other in a cycle.
 *
 * A request ends with exactly one of `translation_request_completed`,
 * `translation_failed` without a target language, or `translation_canceled`.
 * Its content is forgotten when it ends, and so are the texts of its blocks,
 * whose rows stay with their status; only the results stay.
 */
@Injectable()
export class RequestLedger {
    public constructor(
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {}

    /**
     * What an event says of a request.
     *
     * @param request - The request.
     * @returns Its `uuid` and, when it has one, its `reference`, given back unchanged, even when empty.
     */
    public static referenceOf(request: Pick<Request, "uuid" | "reference">): RequestReferenceBody {
        return { uuid: request.uuid, ...(request.reference !== null ? { reference: request.reference } : {}) };
    }

    /**
     * Locks the row of a request until the transaction in progress ends. Every
     * transaction that writes to a request, its targets or its blocks calls it
     * first.
     *
     * Raw SQL because Prisma has no `SELECT ... FOR UPDATE`.
     *
     * @param uuid - The request.
     * @returns Its status, or null when it does not exist.
     */
    public async lock(uuid: string): Promise<RequestStatus | null> {
        const [row] = await activeClient().$queryRaw<{ status: RequestStatus }[]>(Prisma.sql`
            SELECT "status" FROM "translation"."request" WHERE "uuid" = ${uuid}::uuid FOR UPDATE`);

        return row?.status ?? null;
    }

    /**
     * Moves a request to a status, only if it is in one of the statuses given.
     * A move to a status a request ends in also stamps `finished_at`, by the
     * clock of the database, and clears what the request was waiting for.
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
            const closes = CLOSED_STATUSES.includes(to);
            /** Raw SQL so that the step is appended to the history in the same statement that checks the status; Prisma cannot append to a JSON array. */
            const moved = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "translation"."request"
                SET "status" = ${to}::"translation"."RequestStatus",
                    "history" = "history" || jsonb_build_array(${JSON.stringify(step)}::jsonb || jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                    "finished_at" = CASE WHEN ${closes} THEN now() ELSE "finished_at" END,
                    "waiting_for" = CASE WHEN ${closes} THEN 'none'::"translation"."WaitingFor" ELSE "waiting_for" END,
                    "updated_at" = now()
                WHERE "uuid" = ${uuid}::uuid
                  AND "status" IN (${Prisma.join(from.map((status) => Prisma.sql`${status}::"translation"."RequestStatus"`))})`);

            if (moved === 0) return null;

            return await activeClient().request.update({ where: { uuid }, data });
        });
    }

    /**
     * Says what an open request waits for besides its own work: a free slot of
     * the engine, an engine that does not answer, or nothing. Written only
     * when it changes, so that the jobs that find nothing new write nothing.
     *
     * @param uuid - The request.
     * @param waitingFor - What it waits for now.
     */
    public async waiting(uuid: string, waitingFor: WaitingFor): Promise<void> {
        await activeClient().request.updateMany({
            where: { uuid, status: { in: [...ACTIVE_STATUSES] }, waitingFor: { not: waitingFor } },
            data: { waitingFor },
        });
    }

    /**
     * Fails a whole request that is still being worked on, with every target
     * language still open, withdraws its queued jobs and publishes
     * `translation_failed` without a target.
     *
     * @param uuid - The request.
     * @param failure - Why, as the event tells it.
     * @returns Whether the request was still being worked on.
     */
    public async fail(uuid: string, failure: FailureBody): Promise<boolean> {
        return await runTransaction(async () => {
            await this.lock(uuid);

            const failed = await this.move(uuid, ACTIVE_STATUSES, RequestStatus.FAILED, {
                failure: failure as unknown as Prisma.InputJsonValue,
                content: Prisma.DbNull,
            }, failure.reason_code);

            if (!failed) return false;

            const open = await activeClient().target.findMany({ where: { requestUuid: uuid, status: { in: [...OPEN_TARGET_STATUSES] } }, select: { language: true } });

            await this.endTargets(uuid, null, OPEN_TARGET_STATUSES, TargetStatus.FAILED, failure);
            await this.close(uuid, open.map((target) => target.language), BlockStatus.FAILED, `the request failed: ${failure.reason_code}`);
            await this.outbox.record([{ name: "translation_failed", body: { request: RequestLedger.referenceOf(failed), failure } }]);

            return true;
        });
    }

    /**
     * Fails one target language that is still open, withdraws its queued jobs,
     * publishes `translation_failed` for it and closes the request if it was
     * the last open one.
     *
     * @param request - The request.
     * @param language - The target language.
     * @param failure - Why.
     * @returns Whether the target was still open.
     */
    public async failTarget(request: Pick<Request, "uuid" | "reference">, language: string, failure: FailureBody): Promise<boolean> {
        return await runTransaction(async () => {
            await this.lock(request.uuid);

            const count = await this.endTargets(request.uuid, [language], OPEN_TARGET_STATUSES, TargetStatus.FAILED, failure);

            if (count === 0) return false;

            await this.close(request.uuid, [language], BlockStatus.FAILED, `the target ${language} failed: ${failure.reason_code}`);
            await this.outbox.record([{ name: "translation_failed", body: { request: RequestLedger.referenceOf(request), target_language: language, failure } }]);
            await this.closeIfDone(request.uuid);

            return true;
        });
    }

    /**
     * Closes a request once none of its target languages is open, and
     * publishes `translation_request_completed`: `completed` when every one is
     * done, `partially_completed` when some are done and some failed, and
     * `failed`, with a failure that sums up those of the languages, when none
     * is done. The row of the request is locked first, so that two languages
     * finishing at once do not both miss the close.
     *
     * @param uuid - The request.
     * @returns Whether the request was closed now.
     */
    public async closeIfDone(uuid: string): Promise<boolean> {
        return await runTransaction(async () => {
            await this.lock(uuid);

            const targets = await activeClient().target.findMany({ where: { requestUuid: uuid }, orderBy: { language: "asc" } });

            if (targets.length === 0 || targets.some((target) => OPEN_TARGET_STATUSES.includes(target.status))) return false;

            const done = targets.filter((target) => target.status === TargetStatus.DONE).length;
            const outcome: RequestOutcome = done === targets.length ? "completed" : done > 0 ? "partially_completed" : "failed";
            const failure = outcome === "failed" ? RequestLedger.summary(targets) : null;
            const to = outcome === "completed" ? RequestStatus.COMPLETED : outcome === "partially_completed" ? RequestStatus.PARTIALLY_COMPLETED : RequestStatus.FAILED;
            const closed = await this.move(uuid, [RequestStatus.TRANSLATING], to, {
                content: Prisma.DbNull,
                ...(failure ? { failure: failure as unknown as Prisma.InputJsonValue } : {}),
            }, failure?.reason_code);

            if (!closed) return false;

            const outcomes: TargetOutcomeBody[] = targets.map((target) => ({
                language: target.language,
                status: target.status === TargetStatus.DONE ? "done" : "failed",
                ...(target.status === TargetStatus.DONE ? {} : { reason_code: RequestLedger.failureOf(target)?.reason_code ?? "canceled" }),
            }));

            await this.outbox.record([{
                name: "translation_request_completed",
                body: { request: RequestLedger.referenceOf(closed), status: outcome, partial: outcome === "partially_completed", targets: outcomes, ...(failure ? { failure } : {}) },
            }]);

            return true;
        });
    }

    /**
     * Cancels a request that is still being worked on, and erases what is left
     * of it: its content, the texts of its blocks, the results of the languages
     * already done; its queued jobs, its plan included, are withdrawn. A request that has already
     * ended (completed, partially completed, failed or canceled) stays exactly
     * as it is, results included.
     *
     * @param uuid - The request.
     * @returns The request after the cancellation, or `null` when it had already ended.
     */
    public async cancel(uuid: string): Promise<Request | null> {
        return await runTransaction(async () => {
            const status = await this.lock(uuid);

            if (!status || !ACTIVE_STATUSES.includes(status)) return null;

            const canceled = await this.move(uuid, ACTIVE_STATUSES, RequestStatus.CANCELED, { content: Prisma.DbNull }, "canceled");

            if (!canceled) return null;

            const languages = (await activeClient().target.findMany({ where: { requestUuid: uuid }, select: { language: true } })).map((target) => target.language);

            await this.endTargets(uuid, null, OPEN_TARGET_STATUSES, TargetStatus.CANCELED, null);
            await this.close(uuid, languages, BlockStatus.CANCELED, "the request was canceled");
            await this.queue.withdraw(ProcessType.TRANSLATION_PLAN, [{ requestUuid: uuid }], "the request was canceled");
            await activeClient().result.deleteMany({ where: { requestUuid: uuid } });
            await this.outbox.record([{ name: "translation_canceled", body: { request: RequestLedger.referenceOf(canceled) } }]);

            return canceled;
        });
    }

    /**
     * Ends target languages of a request that are in one of the statuses
     * given, stamping `finished_at` by the clock of the database.
     *
     * Raw SQL because "now" is the clock of the database and Prisma stamps
     * with the clock of this host.
     *
     * @param uuid - The request.
     * @param languages - The target languages, or null for every one.
     * @param from - The statuses they may be in.
     * @param to - The status they end in.
     * @param failure - Why they failed, when they did.
     * @returns How many ended.
     */
    public async endTargets(uuid: string, languages: readonly string[] | null, from: readonly TargetStatus[], to: TargetStatus, failure: FailureBody | null): Promise<number> {
        return await activeClient().$executeRaw(Prisma.sql`
            UPDATE "translation"."target"
            SET "status" = ${to}::"translation"."TargetStatus",
                "failure" = COALESCE(${failure === null ? null : JSON.stringify(failure)}::jsonb, "failure"),
                "finished_at" = now()
            WHERE "request_uuid" = ${uuid}::uuid
              ${languages === null ? Prisma.empty : Prisma.sql`AND "language" = ANY(${[...languages]}::text[])`}
              AND "status" IN (${Prisma.join(from.map((status) => Prisma.sql`${status}::"translation"."TargetStatus"`))})`);
    }

    /**
     * Closes the blocks and the queued jobs of target languages that ended
     * without a result: the blocks not translated take the status given, every
     * block forgets its texts, the calls to the engine still open turn
     * `failed`, and the block and assembly jobs still queued are withdrawn.
     *
     * @param uuid - The request.
     * @param languages - The target languages.
     * @param status - `FAILED` or `CANCELED`.
     * @param reason - Why, for the jobs withdrawn.
     */
    private async close(uuid: string, languages: readonly string[], status: BlockStatus, reason: string): Promise<void> {
        if (languages.length === 0) return;

        const open = await activeClient().block.findMany({
            where: { requestUuid: uuid, language: { in: [...languages] }, status: { in: [...OPEN_BLOCK_STATUSES] } },
            select: { language: true, index: true },
        });

        await activeClient().block.updateMany({ where: { requestUuid: uuid, language: { in: [...languages] }, status: { in: [...OPEN_BLOCK_STATUSES] } }, data: { status } });
        await activeClient().block.updateMany({ where: { requestUuid: uuid, language: { in: [...languages] } }, data: { items: Prisma.DbNull, translations: Prisma.DbNull } });

        for (const language of languages) {
            await activeClient().engineCall.updateMany({ where: { status: { in: [...OPEN_CALL_STATUSES] }, ...EngineCallKeys.of(uuid, language) }, data: { status: EngineCallStatus.failed } });
        }

        await this.queue.withdraw(ProcessType.TRANSLATION_BLOCK, open.map((block) => ({ requestUuid: uuid, language: block.language, index: block.index })), reason);
        await this.queue.withdraw(ProcessType.TRANSLATION_ASSEMBLY, languages.map((language) => ({ requestUuid: uuid, language })), reason);
    }

    /**
     * The failure of a request none of whose target languages is done: the
     * code they share, or `targets_failed` when they differ.
     *
     * @param targets - The target languages, every one ended.
     * @returns The failure.
     */
    private static summary(targets: readonly Target[]): FailureBody {
        const failures = targets.map((target) => ({ language: target.language, failure: RequestLedger.failureOf(target) }));
        const codes = [...new Set(failures.map((one) => one.failure?.reason_code ?? "canceled"))];

        return {
            reason_code: codes.length === 1 ? codes[0]! : "targets_failed",
            message: `No target language could be translated: ${failures.map((one) => `${one.language} (${one.failure?.reason_code ?? "canceled"})`).join(", ")}.`,
            retryable: failures.some((one) => one.failure?.retryable === true),
            attempts: Math.max(0, ...failures.map((one) => one.failure?.attempts ?? 0)),
        };
    }

    private static failureOf(target: Target): FailureBody | null {
        return (target.failure ?? null) as unknown as FailureBody | null;
    }
}
