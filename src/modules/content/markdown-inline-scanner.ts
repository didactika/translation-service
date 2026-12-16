import SortedPositions from "./sorted-positions";
import type { TextRange } from "../../types/content/document-scan.types";

/**
 * Finds, in the text of one line of Markdown, what is kept as it is: inline
 * code, the opening of an image, link targets and references, inline HTML,
 * brackets, and the closing hashes of a heading. Each is found by looking
 * ahead from where it starts to where it ends, with every closing character
 * indexed once, so that a line of any length and content is read in linear
 * time, never by trying every place against every other.
 */
export default class MarkdownInlineScanner {
    /**
     * The literal runs of a line, in order and without overlaps. Where several
     * could start at one place the first of this order wins: inline code, `![`,
     * a link target `](…)`, a reference `][…]`, inline HTML `<…>`, `[`, `]`, and
     * the closing hashes of a heading with the spaces around them.
     *
     * @param text - The text of the line, without its leading markup.
     * @returns The runs to keep.
     */
    public static literals(text: string): TextRange[] {
        const backticks = new SortedPositions(text, "`");
        const parentheses = new SortedPositions(text, ")");
        const brackets = new SortedPositions(text, "]");
        const angles = new SortedPositions(text, ">");
        const closingHashes = MarkdownInlineScanner.closingHashes(text);
        const ranges: TextRange[] = [];
        let at = 0;

        while (at < text.length) {
            if (at === closingHashes) {
                ranges.push({ start: at, end: text.length });

                break;
            }

            const end = MarkdownInlineScanner.literalAt(text, at, backticks, parentheses, brackets, angles);

            if (end > at) {
                ranges.push({ start: at, end });
                at = end;
            } else {
                at += 1;
            }
        }

        return ranges;
    }

    /**
     * Where the literal that starts at a place ends.
     *
     * @param text - The text.
     * @param at - The place.
     * @param backticks - The backticks of the text.
     * @param parentheses - Its closing parentheses.
     * @param brackets - Its closing brackets.
     * @param angles - Its closing angle brackets.
     * @returns The end of the literal, or `at` when none starts there.
     */
    private static literalAt(text: string, at: number, backticks: SortedPositions, parentheses: SortedPositions, brackets: SortedPositions, angles: SortedPositions): number {
        const character = text[at];

        if (character === "`") {
            let opened = at;

            while (text[opened] === "`") opened += 1;

            const closing = backticks.next(opened);

            if (closing === -1) return opened - at >= 2 ? opened : at;

            let closed = closing;

            while (text[closed] === "`") closed += 1;

            return closed;
        }

        if (character === "!") return text[at + 1] === "[" ? at + 2 : at;

        if (character === "]") {
            const target = text[at + 1] === "(" ? parentheses.next(at + 2) : -1;

            if (target !== -1) return target + 1;

            const reference = text[at + 1] === "[" ? brackets.next(at + 2) : -1;

            return reference !== -1 ? reference + 1 : at + 1;
        }

        if (character === "<") {
            const closing = angles.next(at + 1);

            return closing > at + 1 ? closing + 1 : at;
        }

        return character === "[" ? at + 1 : at;
    }

    /**
     * Where the closing hashes of a heading start: spaces, one or more `#`
     * and nothing but spaces after them up to the end.
     *
     * @param text - The text.
     * @returns The first of those spaces, or -1 when the text does not end so.
     */
    private static closingHashes(text: string): number {
        const space = (index: number): boolean => /\s/.test(text[index] ?? "");
        let hashesEnd = text.length;

        while (hashesEnd > 0 && space(hashesEnd - 1)) hashesEnd -= 1;

        let hashesStart = hashesEnd;

        while (hashesStart > 0 && text[hashesStart - 1] === "#") hashesStart -= 1;

        if (hashesStart === hashesEnd) return -1;

        let start = hashesStart;

        while (start > 0 && space(start - 1)) start -= 1;

        return start < hashesStart ? start : -1;
    }
}
