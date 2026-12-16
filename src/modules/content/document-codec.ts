import HtmlTokenScanner from "./html-token-scanner";
import MarkdownInlineScanner from "./markdown-inline-scanner";
import MarkdownTableSeparator from "./markdown-table-separator";
import PieceBuilder from "./piece-builder";
import type { DocumentFormat } from "../../types/translation/translation.types";
import type { ParsedDocument } from "../../types/content/document-codec.types";

const HTML_ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

const HTML_LITERAL_ELEMENTS = new Set(["script", "style", "pre", "code", "textarea", "svg", "math"]);

/** What a numeric entity that names no character, or names one a database cannot hold, becomes. */
const REPLACEMENT_CHARACTER = "\uFFFD";

/** The largest code point of Unicode. */
const MAX_CODE_POINT = 0x10ffff;

/**
 * Takes a document apart into the text to translate and everything else, and
 * puts it back together with the translated text, so that the format survives:
 *
 * - `plain`: every line is a slot; blank lines and the spaces around each line are kept.
 * - `markdown`: the markup at the start of a line (headings, quotes, lists, tasks),
 *   the bars of table rows, inline code, link targets, images and HTML are kept, and
 *   emphasis travels inside the text; fenced and
 *   indented code blocks and horizontal rules are kept whole; the rest is translated.
 * - `html`: tags, comments and the content of `script`, `style`, `pre`, `code`,
 *   `textarea`, `svg` and `math` are kept; every text node is translated, its
 *   entities decoded before and the text escaped after. A numeric entity that
 *   names no character (past U+10FFFF, a surrogate) or names NUL becomes U+FFFD,
 *   as HTML parsers do, so that no document makes the parse throw or the text
 *   impossible to store.
 *
 * A piece of text without any letter (numbers, punctuation) is kept, not translated.
 */
export default class DocumentCodec {
    /**
     * Takes a document apart.
     *
     * @param format - The format of the document.
     * @param text - The document.
     * @returns Its literal pieces and its slots.
     */
    public static parse(format: DocumentFormat, text: string): ParsedDocument {
        const builder = new PieceBuilder();

        if (format === "html") DocumentCodec.parseHtml(text, builder);
        else if (format === "markdown") DocumentCodec.parseMarkdown(text, builder);
        else DocumentCodec.parsePlain(text, builder);

        return builder.build();
    }

    /**
     * Puts a document back together.
     *
     * @param format - The format of the document.
     * @param parsed - The document taken apart.
     * @param texts - The text of each slot, translated.
     * @returns The document.
     */
    public static render(format: DocumentFormat, parsed: ParsedDocument, texts: readonly string[]): string {
        return parsed.pieces.map((piece) => (typeof piece === "string" ? piece : format === "html" ? DocumentCodec.escapeHtml(texts[piece] ?? "") : texts[piece] ?? "")).join("");
    }

    private static parsePlain(text: string, builder: PieceBuilder): void {
        const lines = text.split("\n");

        lines.forEach((line, index) => {
            builder.text(line);

            if (index < lines.length - 1) builder.literal("\n");
        });
    }

    private static parseMarkdown(text: string, builder: PieceBuilder): void {
        const lines = text.split("\n");
        let fence: string | null = null;
        let previousBlank = true;

        lines.forEach((line, index) => {
            const newline = index < lines.length - 1 ? "\n" : "";
            const opening = /^\s{0,3}(`{3,}|~{3,})/.exec(line);

            if (fence !== null) {
                builder.literal(line + newline);

                if (opening && opening[1]!.startsWith(fence[0]!) && opening[1]!.length >= fence.length) fence = null;

                return;
            }

            if (opening) {
                fence = opening[1]!;
                builder.literal(line + newline);
                previousBlank = false;

                return;
            }

            const blank = line.trim() === "";
            const indentedCode = previousBlank && /^( {4}|\t)/.test(line) && !blank;
            const rule = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line);
            const reference = /^\s{0,3}\[[^\]]+\]:\s*\S+/.test(line);
            const tableSeparator = MarkdownTableSeparator.test(line);

            if (blank || indentedCode || rule || reference || tableSeparator) {
                builder.literal(line + newline);
                previousBlank = blank || (previousBlank && indentedCode);

                return;
            }

            previousBlank = false;

            if (/^\s*\|.*\|\s*$/.test(line)) {
                const cells = line.split("|");

                cells.forEach((cell, position) => {
                    DocumentCodec.markdownInline(cell, builder);

                    if (position < cells.length - 1) builder.literal("|");
                });
                builder.literal(newline);

                return;
            }

            const prefix = /^(\s*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)*)/.exec(line)![1]!;

            builder.literal(prefix);
            DocumentCodec.markdownInline(line.slice(prefix.length), builder);
            builder.literal(newline);
        });
    }

    private static markdownInline(text: string, builder: PieceBuilder): void {
        let at = 0;

        for (const range of MarkdownInlineScanner.literals(text)) {
            builder.text(text.slice(at, range.start));
            builder.literal(text.slice(range.start, range.end));
            at = range.end;
        }

        builder.text(text.slice(at));
    }

    private static parseHtml(text: string, builder: PieceBuilder): void {
        let at = 0;
        let literalUntil: string | null = null;

        for (const token of HtmlTokenScanner.tokens(text)) {
            const between = text.slice(at, token.start);
            const written = text.slice(token.start, token.end);
            const name = token.name?.toLowerCase();
            const closing = written.startsWith("</");

            if (literalUntil !== null) {
                builder.literal(between + written);

                if (closing && name === literalUntil) literalUntil = null;
            } else {
                builder.text(DocumentCodec.decodeHtml(between), between);
                builder.literal(written);

                if (!closing && name && HTML_LITERAL_ELEMENTS.has(name) && !written.endsWith("/>")) literalUntil = name;
            }

            at = token.end;
        }

        const rest = text.slice(at);

        if (literalUntil !== null) builder.literal(rest);
        else builder.text(DocumentCodec.decodeHtml(rest), rest);
    }

    private static decodeHtml(text: string): string {
        return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, entity: string) => {
            if (entity.startsWith("#x")) return DocumentCodec.character(Number.parseInt(entity.slice(2), 16));
            if (entity.startsWith("#")) return DocumentCodec.character(Number.parseInt(entity.slice(1), 10));

            return HTML_ENTITIES[entity] ?? whole;
        });
    }

    /**
     * The character a numeric entity names, or U+FFFD when it names none a text can hold.
     *
     * @param codePoint - The number of the entity.
     * @returns The character.
     */
    private static character(codePoint: number): string {
        const surrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;

        if (!Number.isSafeInteger(codePoint) || codePoint <= 0 || codePoint > MAX_CODE_POINT || surrogate) return REPLACEMENT_CHARACTER;

        return String.fromCodePoint(codePoint);
    }

    private static escapeHtml(text: string): string {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
}
