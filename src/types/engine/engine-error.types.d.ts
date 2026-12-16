/**
 * How a call to the engine went wrong, which decides what the job does next:
 *
 * - `busy`: the engine is full or is loading the model; the job waits without
 *   spending an attempt.
 * - `rejected`: the engine refused the call; the target fails with the code of
 *   the engine when asking again cannot help (`retryable: false`), and the job
 *   is tried again otherwise.
 * - `unavailable`: the engine failed, or cannot be used now (`outage`); the job
 *   is tried again, or waits for the engine without spending an attempt.
 */
export type EngineErrorKind = "busy" | "rejected" | "unavailable";
