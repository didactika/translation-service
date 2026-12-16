/** A run of a text, from `start` up to, not including, `end`. */
export interface TextRange {
    readonly start: number;
    readonly end: number;
}

/** A tag, a comment, a CDATA section or a declaration of an HTML document. */
export interface HtmlToken extends TextRange {
    /** The name of the element of a tag, as written; none for comments, CDATA and declarations. */
    readonly name: string | undefined;
}
