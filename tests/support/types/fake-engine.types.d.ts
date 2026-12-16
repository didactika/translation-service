/** One call the fake engine received. */
export interface FakeCall {
    readonly method: string;
    readonly path: string;
    readonly body: Record<string, unknown> | null;
}
