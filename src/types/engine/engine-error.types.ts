/**
 * How a call to the engine went wrong, which decides what the job does next:
 *
 * - `busy`: the engine is full or is loading the model; the job waits without
 *   spending an attempt.
 * - `rejected`: the pair has no route or the text cannot be translated; the
 *   target fails with the engine's code.
 * - `unavailable`: the engine failed or did not answer; the job is tried again.
 */
export type EngineErrorKind = "busy" | "rejected" | "unavailable";
