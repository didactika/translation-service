import type { DocumentFormat } from "../../types/translation/translation.types";

/** A document taken apart: literal pieces kept as they are, and slots of text to translate. */
export interface ParsedDocument {
    /** The pieces in order: a string is kept as it is, a number is the slot it stands for. */
    readonly pieces: readonly (string | number)[];
    /** The texts to translate, by slot. */
    readonly slots: readonly string[];
}

const LETTER = /\p{L}/u;

const HTML_ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

const HTML_LITERAL_ELEMENTS = new Set(["script", "style", "pre", "code", "textarea", "svg", "math"]);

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
 *   entities decoded before and the text escaped after.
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
            const tableSeparator = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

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
        const literal = /(`+[^`]*`+|!\[|\]\([^)]*\)|\]\[[^\]]*\]|<[^>]+>|\[|\]|\s+#+\s*$)/g;
        let at = 0;

        for (const match of text.matchAll(literal)) {
            builder.text(text.slice(at, match.index));
            builder.literal(match[0]);
            at = match.index + match[0].length;
        }

        builder.text(text.slice(at));
    }

    private static parseHtml(text: string, builder: PieceBuilder): void {
        const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/?([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/g;
        let at = 0;
        let literalUntil: string | null = null;

        for (const match of text.matchAll(token)) {
            const between = text.slice(at, match.index);
            const name = match[1]?.toLowerCase();
            const closing = match[0].startsWith("</");

            if (literalUntil !== null) {
                builder.literal(between + match[0]);

                if (closing && name === literalUntil) literalUntil = null;
            } else {
                builder.text(DocumentCodec.decodeHtml(between), between);
                builder.literal(match[0]);

                if (!closing && name && HTML_LITERAL_ELEMENTS.has(name) && !match[0].endsWith("/>")) literalUntil = name;
            }

            at = match.index + match[0].length;
        }

        const rest = text.slice(at);

        if (literalUntil !== null) builder.literal(rest);
        else builder.text(DocumentCodec.decodeHtml(rest), rest);
    }

    private static decodeHtml(text: string): string {
        return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, entity: string) => {
            if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
            if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));

            return HTML_ENTITIES[entity] ?? whole;
        });
    }

    private static escapeHtml(text: string): string {
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
}

/** Collects literal pieces and slots, keeping the spaces around a slot as literals. */
class PieceBuilder {
    private readonly pieces: (string | number)[] = [];

    private readonly slots: string[] = [];

    /**
     * Adds a piece kept as it is.
     *
     * @param text - The piece.
     */
    public literal(text: string): void {
        if (text.length === 0) return;

        const last = this.pieces.length - 1;

        if (typeof this.pieces[last] === "string") this.pieces[last] += text;
        else this.pieces.push(text);
    }

    /**
     * Adds a piece of text: a slot when it has a letter, a literal otherwise.
     *
     * @param text - The text to translate, decoded.
     * @param original - The piece as written, kept when it is not translated.
     */
    public text(text: string, original: string = text): void {
        if (!LETTER.test(text)) {
            this.literal(original);

            return;
        }

        const leading = /^\s*/.exec(text)![0];
        const trailing = /\s*$/.exec(text)![0];
        const originalLeading = /^\s*/.exec(original)![0];
        const originalTrailing = /\s*$/.exec(original)![0];

        this.literal(originalLeading);
        this.pieces.push(this.slots.length);
        this.slots.push(text.slice(leading.length, text.length - trailing.length).replace(/\s+/g, " "));
        this.literal(originalTrailing);
    }

    /**
     * The document taken apart.
     *
     * @returns Its pieces and slots.
     */
    public build(): ParsedDocument {
        return { pieces: this.pieces, slots: this.slots };
    }
}
