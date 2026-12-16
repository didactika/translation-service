import type { ParsedDocument } from "../../types/content/document-codec.types";

const LETTER = /\p{L}/u;

/**
 * Collects the literal pieces and the slots of a document taken apart,
 * keeping the spaces around a slot as literals.
 */
export default class PieceBuilder {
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
