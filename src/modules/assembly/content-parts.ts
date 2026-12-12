import { createHash } from "node:crypto";
import type { SegmentItem, TextItem, TranslatedContent } from "../../types/translation/translation.types";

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

/** The envelope fields the outbox adds, with the longest values they can take. */
const ENVELOPE_PLACEHOLDER = { uuid: "00000000-0000-0000-0000-000000000000", fired_at: "2026-01-01T00:00:00.000Z" };

/**
 * Fingerprints a translated content and cuts it into ordered parts that each
 * fit in one event of at most `EVENT_MAX_BYTES`: items for texts and segments,
 * runs of whole lines for a document. Joined in order, the parts give the
 * content back exactly.
 */
export default class ContentParts {
    /**
     * An item with its keys in the canonical order: `start_ms`, `end_ms` (for
     * segments), `text` and, when there is one, `language`.
     *
     * @param item - The item, its keys in any order.
     * @returns The same item, its keys in the canonical order.
     */
    public static canonical<T extends TextItem | SegmentItem>(item: T): T {
        const timed = "start_ms" in item ? { start_ms: item.start_ms, end_ms: item.end_ms } : {};

        return { ...timed, text: item.text, ...(item.language === undefined ? {} : { language: item.language }) } as T;
    }

    /**
     * The fingerprint of a translated content.
     *
     * @param content - The content.
     * @returns Its SHA-256, its size and how many items it has.
     */
    public static fingerprint(content: TranslatedContent): ContentFingerprint {
        const data = content.type === "document" ? content.text : JSON.stringify((content.items as (TextItem | SegmentItem)[]).map((item) => ContentParts.canonical(item)));

        return { sha256: createHash("sha256").update(data).digest("hex"), bytes: Buffer.byteLength(data), item_count: content.type === "document" ? 1 : content.items.length };
    }

    /**
     * Cuts a content into parts.
     *
     * @param content - The content.
     * @param shell - Everything the event carries besides the content of the part, with the part number at its widest.
     * @param limit - The largest event, in bytes.
     * @returns One content per event, in order.
     * @throws Error when not even one item, or one character, fits in an event.
     */
    public static split(content: TranslatedContent, shell: object, limit: number): ContentPart[] {
        const empty: ContentPart = content.type === "document" ? { type: "document", format: content.format, text: "" } : { type: content.type, items: [] } as ContentPart;
        const budget = limit - Buffer.byteLength(JSON.stringify({ ...ENVELOPE_PLACEHOLDER, ...shell, content: empty }));

        if (content.type === "document") return ContentParts.splitText(content.text, budget).map((text) => ({ type: "document", format: content.format, text }));

        const chunks: (TextItem | SegmentItem)[][] = [[]];
        let used = 0;

        for (const item of content.items as (TextItem | SegmentItem)[]) {
            const size = Buffer.byteLength(JSON.stringify(item));

            if (size > budget) throw new Error(`An item of ${size} bytes does not fit in an event of ${limit} bytes`);

            const current = chunks.at(-1)!;

            if (current.length > 0 && used + size + 1 > budget) {
                chunks.push([item]);
                used = size;
            } else {
                current.push(item);
                used += size + (current.length > 1 ? 1 : 0);
            }
        }

        return chunks.map((items) => ({ type: content.type, items }) as ContentPart);
    }

    private static splitText(text: string, budget: number): string[] {
        const size = (piece: string): number => Buffer.byteLength(JSON.stringify(piece)) - 2;

        if (budget <= 8) throw new Error("Not even one character fits in an event");
        if (size(text) <= budget) return [text];

        const parts: string[] = [];
        let current = "";

        for (const line of text.split(/(?<=\n)/)) {
            if (size(current + line) <= budget) {
                current += line;
                continue;
            }

            if (current) parts.push(current);

            current = "";

            for (const character of line) {
                if (size(current + character) > budget) {
                    parts.push(current);
                    current = "";
                }

                current += character;
            }
        }

        if (current) parts.push(current);

        return parts;
    }
}
