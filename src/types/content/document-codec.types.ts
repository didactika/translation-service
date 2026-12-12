/** A document taken apart: literal pieces kept as they are, and slots of text to translate. */
export interface ParsedDocument {
    /** The pieces in order: a string is kept as it is, a number is the slot it stands for. */
    readonly pieces: readonly (string | number)[];
    /** The texts to translate, by slot. */
    readonly slots: readonly string[];
}
