/** The answer of `POST /v1/translate`. */
export interface ImmediateResult {
    readonly source_language: string;
    readonly target_language: string;
    readonly texts: string[];
    readonly route: { model: string; score: number | null };
}
