import type { ProcessType } from "@prisma/client";

/** What every job keeps, whatever its type. */
export interface ProcessDetailsBase {
    /** Why the last attempt did not finish it. */
    lastReason?: string;

    /** How many times the job waited without spending an attempt. */
    waits?: number;

    /** Why the job was deliberately not done. */
    skippedReason?: string;

    /** When the job started its current run of waits, as an ISO instant; waiting past the ceiling fails it. */
    waitingSince?: string;
}

/** The plan of a request. */
export interface RequestJobDetails extends ProcessDetailsBase {
    /** The `request.uuid` of the translation. */
    requestUuid: string;
    /** The failure code the request gets if the job runs out of attempts. */
    failureCode?: string;
}

/** The assembly of one target language of a request. */
export interface TargetJobDetails extends RequestJobDetails {
    /** The target language. */
    language: string;
}

/** The translation of one block of a target language. */
export interface BlockJobDetails extends TargetJobDetails {
    /** Position of the block among those of its target language, from 0. */
    index: number;
}

/** One target swept past its retention. */
export interface RetentionCleanupDetails extends ProcessDetailsBase {
    target:
        | "finished_job"
        | "failed_job"
        | "engine_call"
        | "audit_entry"
        | "message"
        | "received_message"
        | "metric"
        | "result"
        | "request";
}

/** An order taken from the bus, as it came, applied by the worker with others in one batch. */
export interface OrderIntakeDetails extends ProcessDetailsBase {
    /** The `uuid` of the envelope of the order: a delivery repeated by the broker adds nothing. */
    orderUuid: string;
    /** `translate_content` or `cancel_translation`. */
    name: "translate_content" | "cancel_translation";
    /** The order, validated. */
    order: Record<string, unknown>;
}

/** The payload of each job type. */
export interface ProcessDetailsByType {
    [ProcessType.ORDER_INTAKE]: OrderIntakeDetails;
    [ProcessType.TRANSLATION_PLAN]: RequestJobDetails;
    [ProcessType.TRANSLATION_BLOCK]: BlockJobDetails;
    [ProcessType.TRANSLATION_ASSEMBLY]: TargetJobDetails;
    [ProcessType.RETENTION_CLEANUP]: RetentionCleanupDetails;
}

/** The payload of any job. */
export type ProcessDetails = ProcessDetailsByType[ProcessType];
