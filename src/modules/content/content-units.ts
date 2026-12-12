import DocumentCodec, { type ParsedDocument } from "./document-codec";
import type { Content, SegmentItem, TextItem, TranslatedContent, Unit } from "../../types/translation/translation.types";

/** The units of a content, and the document taken apart when it is one. */
export interface ContentUnits {
    readonly units: readonly Unit[];
    readonly document: ParsedDocument | null;
}

/**
 * Turns any content into units to translate, each in its source language, and
 * puts the translated units back into a content of the same kind.
 */
export default class ContentUnitsBuilder {
    /**
     * The units of a content.
     *
     * @param content - The content.
     * @param sourceLanguage - The main language: that of every unit that does not say its own.
     * @returns The units, in order, and the document taken apart.
     */
    public static of(content: Content, sourceLanguage: string): ContentUnits {
        if (content.type === "document") {
            const document = DocumentCodec.parse(content.format, content.text);

            return { units: document.slots.map((text, index) => ({ index, text, language: sourceLanguage })), document };
        }

        if (content.type === "segments") {
            return {
                units: content.items.map((item, index) => ({ index, text: item.text, language: item.language ?? sourceLanguage, start_ms: item.start_ms, end_ms: item.end_ms })),
                document: null,
            };
        }

        return { units: content.items.map((item, index) => ({ index, text: item.text, language: item.language ?? sourceLanguage })), document: null };
    }

    /**
     * Puts translated units back into a content of the same kind.
     *
     * @param content - The content as it was asked for.
     * @param units - Its units.
     * @param document - The document taken apart, when it is one.
     * @param texts - The text of each unit in the target language, or the original text when it was not translated.
     * @param kept - The language of each unit left in its own language, by index.
     * @returns The translated content.
     */
    public static assemble(content: Content, units: ContentUnits, texts: readonly string[], kept: ReadonlyMap<number, string>): TranslatedContent {
        if (content.type === "document") return { type: "document", format: content.format, text: DocumentCodec.render(content.format, units.document!, texts) };

        if (content.type === "segments") {
            return {
                type: "segments",
                items: content.items.map((item, index): SegmentItem => ({ start_ms: item.start_ms, end_ms: item.end_ms, text: texts[index] ?? "", ...(kept.has(index) ? { language: kept.get(index)! } : {}) })),
            };
        }

        return { type: "texts", items: content.items.map((_, index): TextItem => ({ text: texts[index] ?? "", ...(kept.has(index) ? { language: kept.get(index)! } : {}) })) };
    }
}
