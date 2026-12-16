import type { FailureBody } from "../events/event.types";
import type { OrderIntakeDetails } from "../queue/process-details.types";

/**
 * An order as the subscriber records it: the order, and the problem found in
 * it when it cannot be stored as it came (a text with NUL or half of a
 * surrogate pair), in which case the order kept is a copy with those
 * characters replaced and the worker fails its request at once.
 */
export interface CheckedOrderIntakeDetails extends OrderIntakeDetails {
    /** Why the order cannot be translated, when the subscriber already knows. */
    problem?: FailureBody;
}

/** An order waiting to be written with the next batch, and how to tell its message how it went. */
export interface PendingIntake {
    readonly details: CheckedOrderIntakeDetails;
    readonly resolve: () => void;
    readonly reject: (error: unknown) => void;
}

/** How one order of a batch went. */
export interface AppliedOrder {
    /** The job of the order. */
    readonly id: number;
    /** The attempts the job had spent before this one. */
    readonly attempts: number;
    /** The order. */
    readonly details: CheckedOrderIntakeDetails;
    /** What went wrong, when it did; the other orders of the batch are kept. */
    readonly error?: Error;
}
