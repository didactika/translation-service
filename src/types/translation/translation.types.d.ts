/** What is translated: loose texts, timed segments or a whole document. */
export type ContentKind = "texts" | "segments" | "document";

/** The formats a document may come in. */
export type DocumentFormat = "plain" | "markdown" | "html";

/** A loose text, in its language when it is not the main one. */
export interface TextItem {
    readonly text: string;
    readonly language?: string;
}

/** A timed segment, in its language when it is not the main one. */
export interface SegmentItem {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly text: string;
    readonly language?: string;
}

/** The content of a request, as it was asked for. */
export type Content =
    | { readonly type: "texts"; readonly items: readonly TextItem[] }
    | { readonly type: "segments"; readonly items: readonly SegmentItem[] }
    | { readonly type: "document"; readonly format: DocumentFormat; readonly text: string };

/** The content of a request translated into one language. */
export type TranslatedContent =
    | { readonly type: "texts"; readonly items: TextItem[] }
    | { readonly type: "segments"; readonly items: SegmentItem[] }
    | { readonly type: "document"; readonly format: DocumentFormat; readonly text: string };

/**
 * One piece of the content to translate: a text, a segment, or a run of text
 * of a document, in its source language.
 */
export interface Unit {
    /** Position among the units of the content. */
    readonly index: number;
    readonly text: string;
    readonly language: string;
    readonly start_ms?: number;
    readonly end_ms?: number;
}

/** A block planned: units of one source language, sent to the engine together. */
export interface PlannedBlock {
    readonly index: number;
    readonly source: string;
    readonly units: readonly number[];
}

/** The route the engine used for a pair. */
export interface RouteUsed {
    readonly source: string;
    readonly model: string;
    readonly score: number | null;
}

/** A unit of a target language left without translation, for someone to review. */
export interface ReviewItem {
    /** The position of the unit in the content: the item of a list of texts or segments, the piece of a document. */
    readonly index: number;
    /** Why: `broken`, every translation of it came out broken, so it was left empty, or as it was when it is a single short word. */
    readonly reason: "broken";
}
