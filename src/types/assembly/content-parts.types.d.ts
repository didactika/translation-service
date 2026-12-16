import type { SegmentItem, TextItem } from "../translation/translation.types";

/** The fingerprint of a translated content. */
export interface ContentFingerprint {
    /** SHA-256, in hexadecimal: of the canonical JSON of the items, or of the text of a document. */
    readonly sha256: string;
    /** Size of what the fingerprint covers, in UTF-8. */
    readonly bytes: number;
    /** Items of the content; for a document, 1. */
    readonly item_count: number;
}

/** A part of a translated content, as an event carries it. */
export type ContentPart =
    | { readonly type: "texts"; readonly items: TextItem[] }
    | { readonly type: "segments"; readonly items: SegmentItem[] }
    | { readonly type: "document"; readonly format: string; readonly text: string };
