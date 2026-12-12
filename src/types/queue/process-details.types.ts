import type { ProcessType } from "@prisma/client";

/** What every job keeps, whatever its type. */
export interface ProcessDetailsBase {
    /** Why the last attempt did not finish it. */
    lastReason?: string;

    /** How many times the job waited without spending an attempt. */
    waits?: number;

    /** Why the job was deliberately not done. */
    skippedReason?: string;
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
        | "outbound_call"
        | "audit_entry"
        | "message"
        | "received_message"
        | "metric"
        | "deleted_record"
        | "result"
        | "request";
}

/** The payload of each job type. */
export interface ProcessDetailsByType {
    [ProcessType.TRANSLATION_PLAN]: RequestJobDetails;
    [ProcessType.TRANSLATION_BLOCK]: BlockJobDetails;
    [ProcessType.TRANSLATION_ASSEMBLY]: TargetJobDetails;
    [ProcessType.RETENTION_CLEANUP]: RetentionCleanupDetails;
}

/** The payload of any job. */
export type ProcessDetails = ProcessDetailsByType[ProcessType];
