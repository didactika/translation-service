import type { Request, RequestSource } from "@prisma/client";
import type { z } from "zod";
import type { CancelTranslationOrderSchema, ImmediateTranslationSchema, ResultQuerySchema, TranslateContentOrderSchema, TranslationBodySchema, TranslationListQuerySchema } from "../../modules/requests/request.schemas";
import type { FailureBody } from "../events/event.types";
import type { RouteUsed, TranslatedContent } from "../translation/translation.types";
import type { HistoryEntry } from "./request-ledger.types";

/** What {@link TranslationBodySchema} accepts, once validated. */
export type TranslationBody = z.infer<typeof TranslationBodySchema>;

/** What {@link TranslateContentOrderSchema} accepts, once validated. */
export type TranslateContentOrder = z.infer<typeof TranslateContentOrderSchema>;

/** What {@link CancelTranslationOrderSchema} accepts, once validated. */
export type CancelTranslationOrder = z.infer<typeof CancelTranslationOrderSchema>;

/** What {@link ImmediateTranslationSchema} accepts, once validated. */
export type ImmediateTranslation = z.infer<typeof ImmediateTranslationSchema>;

/** What {@link TranslationListQuerySchema} accepts, once validated. */
export type TranslationListQuery = z.infer<typeof TranslationListQuerySchema>;

/** What {@link ResultQuerySchema} accepts, once validated. */
export type ResultQuery = z.infer<typeof ResultQuerySchema>;

/** A target language of a request, as the API shows it. */
export interface TargetView {
    language: string;
    status: string;
    blocks: { total: number; done: number };
    copied: number;
    untranslated: number;
    routes: RouteUsed[];
    failure: FailureBody | null;
    finished_at: string | null;
}

/** A request as the API shows it. */
export interface TranslationView {
    uuid: string;
    reference: string | null;
    priority: string;
    source: string;
    status: string;
    /** What an open request waits for besides its own work: `none`, `engine_capacity` or `engine_unavailable`. */
    waiting_for: string;
    source_language: string;
    kind: string;
    units: number;
    characters: number;
    targets: TargetView[];
    failure: FailureBody | null;
    history: HistoryEntry[];
    created_at: string;
    started_at: string | null;
    finished_at: string | null;
}

/** A result as `GET /v1/translations/{uuid}/targets/{language}/result` gives it in JSON. */
export interface ResultView {
    request: { uuid: string; reference: string | null };
    target: {
        language: string;
        routes: RouteUsed[];
        copied: number;
        untranslated: number;
        item_count: number;
        sha256: string;
        bytes: number;
        content: TranslatedContent;
    };
    metrics: { compute_ms: number };
    expires_at: string;
}

/** Who asks: a caller of the API or the bus. */
export interface Requester {
    /** The subject of the credential, or `order` for the bus. */
    readonly subject: string;
    /** How the request arrived. */
    readonly source: RequestSource;
    /** Whether the requester may see the requests of everyone. */
    readonly seesAll: boolean;
}

/** A request after it was asked for. */
export interface Submission {
    readonly request: Request;
    /** False when the `request.uuid` already existed and nothing new was created. */
    readonly created: boolean;
}

/** A result written in one of the formats of the API. */
export interface RenderedResult {
    readonly contentType: string;
    readonly body: ResultView | string;
}
