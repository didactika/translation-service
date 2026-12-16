/** The answer of `POST /v1/translate`. */
export interface ImmediateResult {
    readonly source_language: string;
    readonly target_language: string;
    readonly texts: string[];
    readonly route: { model: string; score: number | null };
    /** The texts whose translation came out wrong: they are in `texts` as the model wrote them. Empty when every text came out well. */
    readonly errors: ImmediateTextError[];
}

/** A text of an immediate translation that came out wrong, and why. */
export interface ImmediateTextError {
    /** Its position in `texts`. */
    readonly index: number;
    /** Why: `translation_broken` when the model kept repeating itself or wrote nothing usable, even on a second try. */
    readonly code: string;
}
