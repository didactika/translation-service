import type { EngineErrorKind } from "../../types/engine/engine-error.types";

/** An answer of the engine that is not a success. */
export class EngineError extends Error {
    /**
     * @param kind - What the job should do about it.
     * @param code - The stable code of the engine (`pair_unsupported`, `engine_full`…).
     * @param detail - What happened, without internal data.
     * @param retryable - Whether asking again later may work.
     * @param retryAfterMs - How long the engine asked to wait, when it is busy.
     * @param outage - The engine cannot be used now: no answer, a gateway error, a call past its deadline, or a token or path it does not take. The job waits for it without spending an attempt.
     */
    public constructor(
        public readonly kind: EngineErrorKind,
        public readonly code: string,
        detail: string,
        public readonly retryable: boolean,
        public readonly retryAfterMs?: number,
        public readonly outage = false,
    ) {
        super(detail);
        this.name = "EngineError";
    }
}
