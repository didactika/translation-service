import SortedPositions from "./sorted-positions";
import type { HtmlToken } from "../../types/content/document-scan.types";

/**
 * Finds the tags, comments, CDATA sections and declarations of an HTML
 * document, whose text is everything between them. A comment ends at the
 * first `-->`, a CDATA section at the first `]]>`, a declaration at the first
 * `>`; a tag at the first `>` outside its quoted attribute values, and it is
 * no tag when a quote is not closed or no `>` follows. Every closing sequence
 * is indexed once, and where the attributes starting at a place end is worked
 * out once for all the tags that reach that place, so that a document of any
 * length and content is read in linear time.
 */
export default class HtmlTokenScanner {
    /**
     * The tokens of a document, in order and without overlaps.
     *
     * @param text - The document.
     * @returns Its tokens.
     */
    public static tokens(text: string): HtmlToken[] {
        const scanner = new HtmlTokenScanner(text);
        const tokens: HtmlToken[] = [];

        for (let at = text.indexOf("<"); at !== -1;) {
            const token = scanner.tokenAt(at);

            if (token) tokens.push(token);

            at = text.indexOf("<", token ? token.end : at + 1);
        }

        return tokens;
    }

    private readonly angles: SortedPositions;

    private readonly doubleQuotes: SortedPositions;

    private readonly singleQuotes: SortedPositions;

    private readonly commentEnds: SortedPositions;

    private readonly cdataEnds: SortedPositions;

    private readonly attributeEnds = new Map<number, number>();

    private constructor(private readonly text: string) {
        this.angles = new SortedPositions(text, ">");
        this.doubleQuotes = new SortedPositions(text, "\"");
        this.singleQuotes = new SortedPositions(text, "'");
        this.commentEnds = new SortedPositions(text, "-->");
        this.cdataEnds = new SortedPositions(text, "]]>");
    }

    /**
     * The token that starts at a `<`.
     *
     * @param at - The place of the `<`.
     * @returns The token, or nothing when none starts there.
     */
    private tokenAt(at: number): HtmlToken | null {
        const text = this.text;

        if (text.startsWith("<!", at)) {
            const comment = text.startsWith("<!--", at) ? this.commentEnds.next(at + 4) : -1;

            if (comment !== -1) return { start: at, end: comment + 3, name: undefined };

            const cdata = text.startsWith("<![CDATA[", at) ? this.cdataEnds.next(at + 9) : -1;

            if (cdata !== -1) return { start: at, end: cdata + 3, name: undefined };

            const declaration = this.angles.next(at + 2);

            return declaration === -1 ? null : { start: at, end: declaration + 1, name: undefined };
        }

        const nameStart = text[at + 1] === "/" ? at + 2 : at + 1;

        if (!/[a-zA-Z]/.test(text[nameStart] ?? "")) return null;

        let nameEnd = nameStart + 1;

        while (nameEnd < text.length && /[\w:-]/.test(text[nameEnd]!)) nameEnd += 1;

        const closing = this.attributesEnd(nameEnd);

        return closing === -1 ? null : { start: at, end: closing + 1, name: text.slice(nameStart, nameEnd) };
    }

    /**
     * Where the attributes of a tag that reach a place end: the first `>`
     * outside quotes, or -1 when a quote is not closed or no `>` follows. The
     * answer is kept for every place walked through, which all end the same.
     *
     * @param from - The place, outside any quote.
     * @returns The place of the closing `>`, or -1.
     */
    private attributesEnd(from: number): number {
        const walked: number[] = [];
        let at = from;
        let end: number;

        for (;;) {
            const known = this.attributeEnds.get(at);

            if (known !== undefined) {
                end = known;

                break;
            }

            walked.push(at);

            const next = [this.angles.next(at), this.doubleQuotes.next(at), this.singleQuotes.next(at)].filter((place) => place !== -1);

            if (next.length === 0) {
                end = -1;

                break;
            }

            const special = Math.min(...next);

            if (this.text[special] === ">") {
                end = special;

                break;
            }

            const closed = (this.text[special] === "\"" ? this.doubleQuotes : this.singleQuotes).next(special + 1);

            if (closed === -1) {
                end = -1;

                break;
            }

            at = closed + 1;
        }

        for (const place of walked) this.attributeEnds.set(place, end);

        return end;
    }
}
