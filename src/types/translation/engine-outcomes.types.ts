import type { WaitingFor } from "@prisma/client";
import type { ProcessOutcome } from "../queue/process-queue.types";

/** What a job does about an error of the engine. */
export type EngineVerdict =
    | { readonly action: "wait"; readonly outcome: ProcessOutcome; readonly waitingFor: WaitingFor }
    | { readonly action: "retry"; readonly outcome: ProcessOutcome }
    | { readonly action: "fail"; readonly code: string; readonly message: string; readonly retryable: boolean };

/** How long and how often a job waits for the engine. */
export interface EngineWaitPolicy {
    /** How long a job asks again every few seconds while the engine does not answer, counted from its own first unanswered call. */
    readonly outageGraceMs: number;
    /** How many answers in a row that the model is not loaded make the target language fail. */
    readonly notResidentLimit: number;
}
