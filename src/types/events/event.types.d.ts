import type { ContentPart } from "../assembly/content-parts.types";
import type { ReviewItem, RouteUsed } from "../translation/translation.types";

/** What an event says of the request it belongs to; nothing else of the request travels. */
export interface RequestReferenceBody {
    /** The `request.uuid` of whoever asked. */
    uuid: string;
    /** The `request.reference` of whoever asked, when there was one. */
    reference?: string;
}

/** A target language with its translated content, or one ordered part of it. */
export interface TargetPartBody {
    language: string;
    routes: RouteUsed[];
    copied: number;
    untranslated: number;
    /** The units left without translation, for review; empty when every unit was translated. */
    review: ReviewItem[];
    item_count: number;
    sha256: string;
    bytes: number;
    part: { index: number; count: number };
    content: ContentPart;
}

/** Why a request, or one of its languages, could not be completed. */
export interface FailureBody {
    reason_code: string;
    message: string;
    retryable: boolean;
    attempts: number;
}

/** How each target language of a request ended. */
export interface TargetOutcomeBody {
    language: string;
    status: "done" | "failed";
    reason_code?: string;
}

/**
 * How a request ended once none of its target languages was open: `completed`
 * when every one is done, `partially_completed` when some are done and some
 * failed, `failed` when none is done.
 */
export type RequestOutcome = "completed" | "partially_completed" | "failed";

/** Every event the service publishes, by name. */
export type ServiceEvent =
    | { name: "translation_started"; body: { request: RequestReferenceBody; translation: { source_language: string; target_languages: string[]; kind: string; units: number } } }
    | { name: "translation_completed"; body: { request: RequestReferenceBody; target: TargetPartBody; metrics: { duration_ms: number } } }
    | { name: "translation_failed"; body: { request: RequestReferenceBody; target_language?: string; failure: FailureBody } }
    | { name: "translation_request_completed"; body: { request: RequestReferenceBody; status: RequestOutcome; partial: boolean; targets: TargetOutcomeBody[]; failure?: FailureBody } }
    | { name: "translation_canceled"; body: { request: RequestReferenceBody } }
    | { name: "notification_generated"; body: { notification: { kind: string; severity: "warning" | "error"; details_version: number; details: Record<string, unknown> } } };
