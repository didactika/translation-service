/**
 * Why a job of a translation closed without doing its work: written to
 * `details.closedReason` of the job, so that a skipped job says why in a
 * stable word and a job the worker gave up on (which has none) is told apart.
 */
export type ClosedReason =
    | "request_gone"
    | "request_closed"
    | "target_closed"
    | "block_gone"
    | "target_failed"
    | "request_failed";

/** What a job of a translation keeps between its runs, besides what the queue keeps. */
export interface JobProgress {
    /** Why the job closed without doing its work. */
    closedReason?: ClosedReason;
    /** The code of the engine the job last waited on (`engine_full`, `model_not_resident`, `engine_unavailable`…). */
    waitReason?: string;
    /** When this job first found the engine not answering, in milliseconds since the epoch; cleared once it answers. */
    outageSince?: number;
    /** How many times in a row the engine answered that the model of the route is not loaded. */
    notResidentAnswers?: number;
    /** How many answers of the engine for this block came back short or broken. */
    brokenAnswers?: number;
}
