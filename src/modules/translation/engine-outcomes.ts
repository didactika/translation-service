import { WaitingFor, type ProcessQueue } from "@prisma/client";
import { EngineError } from "../engine/engine.error";
import type { ProcessDetails, RequestJobDetails } from "../../types/queue/process-details.types";
import type { EngineVerdict, EngineWaitPolicy } from "../../types/translation/engine-outcomes.types";
import type { JobProgress } from "../../types/translation/job-progress.types";

/** The failure codes a request or a target language may end with, as the events tell them. */
export const FAILURE_CODES: ReadonlySet<string> = new Set([
    "pair_unsupported",
    "translation_broken",
    "content_too_large",
    "content_invalid",
    "model_not_resident",
    "engine_unavailable",
    "retries_exhausted",
    "targets_failed",
]);

/** How long a job waits between two questions to an engine that does not answer, once its grace is over. */
const OUTAGE_SLOW_RETRY_MS = 30_000;

/** How long a job waits between two questions to an engine that does not answer, during its grace. */
const OUTAGE_RETRY_MS = 5000;

/**
 * Decides what a job does about an error of the engine:
 *
 * - wait, without spending an attempt, while the engine is full, while it
 *   loads the model of the route (until `ENGINE_NOT_RESIDENT_LIMIT` answers in
 *   a row say so, which fails the target with `model_not_resident`), and while
 *   it cannot be used: no answer, a call past its deadline, a gateway error,
 *   a token or path it does not take. While the engine does not answer, a job
 *   asks again every 5 seconds during `ENGINE_UNAVAILABLE_GRACE_MS` from its
 *   own first unanswered call, then every 30 seconds; how long it waits in all
 *   is the ceiling of the worker;
 * - fail the target language at once when the engine refused the call and
 *   says asking again cannot help, whatever its code;
 * - try again, spending an attempt, when the engine failed or refused a call
 *   it says may work later.
 */
export default class EngineOutcomes {
    /**
     * The verdict on an error.
     *
     * @param process - The job.
     * @param error - What went wrong.
     * @param policy - How long a job asks every few seconds, and how many answers that the model is not loaded fail it.
     * @param now - Now, in milliseconds since the epoch.
     * @returns What to do.
     */
    public static judge(process: ProcessQueue, error: unknown, policy: EngineWaitPolicy, now: number = Date.now()): EngineVerdict {
        const details = process.details as unknown as RequestJobDetails & JobProgress;
        const answered: RequestJobDetails & JobProgress = { ...details };

        delete answered.outageSince;
        delete answered.waitReason;

        if (!(error instanceof EngineError)) {
            return { action: "retry", outcome: { id: process.id, result: "retry", error: error instanceof Error ? error : new Error(String(error)), newDetails: EngineOutcomes.details({ ...answered, failureCode: "engine_unavailable" }) } };
        }

        if (error.outage) {
            const since = details.outageSince ?? now;
            const retryAfterMs = now - since < policy.outageGraceMs ? OUTAGE_RETRY_MS : OUTAGE_SLOW_RETRY_MS;

            return {
                action: "wait",
                waitingFor: WaitingFor.engine_unavailable,
                outcome: { id: process.id, result: "notYet", reason: error.code, retryAfterMs, newDetails: EngineOutcomes.details({ ...details, outageSince: since, waitReason: error.code }) },
            };
        }

        if (error.kind === "busy") {
            const notResident = error.code === "model_not_resident" ? (details.notResidentAnswers ?? 0) + 1 : 0;

            if (notResident >= policy.notResidentLimit) {
                return { action: "fail", code: "model_not_resident", message: `The engine answered ${notResident} times in a row that the model of the route is not loaded: ${error.message}`, retryable: false };
            }

            const waiting: RequestJobDetails & JobProgress = { ...answered, waitReason: error.code, ...(notResident > 0 ? { notResidentAnswers: notResident } : {}) };

            if (notResident === 0) delete waiting.notResidentAnswers;

            return {
                action: "wait",
                waitingFor: WaitingFor.engine_capacity,
                outcome: { id: process.id, result: "notYet", reason: error.code, ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}), newDetails: EngineOutcomes.details(waiting) },
            };
        }

        if (error.kind === "rejected" && (!error.retryable || FAILURE_CODES.has(error.code))) {
            return { action: "fail", code: error.code, message: error.message, retryable: false };
        }

        delete answered.notResidentAnswers;

        return { action: "retry", outcome: { id: process.id, result: "retry", reason: error.code, error, newDetails: EngineOutcomes.details({ ...answered, failureCode: "engine_unavailable" }) } };
    }

    /**
     * The details of a job, with what it keeps between runs.
     *
     * @param details - The details and the progress.
     * @returns The details as the queue takes them.
     */
    public static details(details: RequestJobDetails & JobProgress): ProcessDetails {
        return details as unknown as ProcessDetails;
    }
}
