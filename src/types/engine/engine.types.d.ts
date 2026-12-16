/** An item sent to the engine: a text, or a timed segment. */
export type EngineItem = { readonly text: string } | { readonly start_ms: number; readonly end_ms: number; readonly text: string };

/** What the engine answers for a translation. */
export interface EngineTranslation {
    /** One translated text per item, in order. */
    readonly items: string[];
    /** The route the engine used. */
    readonly route: { model: string; score: number | null };
    /** How many items came out broken and were left empty or as they were. */
    readonly broken: number;
    /** The positions of those items; absent from engines older than the field. */
    readonly broken_items?: readonly number[];
}

/** A pair the engine translates. */
export interface EngineRoute {
    readonly source: string;
    readonly target: string;
    readonly model: string;
    readonly score: number | null;
}

/** The threads the engine runs against the cores of its container. */
export interface EngineThreadBudget {
    /** Threads of the slots: slots times threads per slot. */
    readonly slots: number;
    /** Every thread the engine computes with, which it keeps within its cores. */
    readonly total: number;
    /** The cores of the container of the engine. */
    readonly cores: number;
}

/** What the engine says of its capacity. */
export interface EngineCapacity {
    readonly device: string;
    readonly slots: number;
    readonly slots_free: number;
    readonly threads_per_slot: number;
    readonly batch_size: number;
    readonly memory_budget_bytes: number;
    /** The threads of the slots, their total and the cores they share; absent on an older engine. */
    readonly thread_budget?: EngineThreadBudget;
    /** The model chosen with `ENGINE_MODEL`, or null when a routes file names the models. */
    readonly model?: string | null;
    /** Every language some pair reads or writes. */
    readonly languages?: string[];
    readonly models: string[];
}

/** An answer of the engine before it is read: status, body and `Retry-After`. */
export interface RawAnswer {
    readonly status: number;
    readonly body: unknown;
    readonly retryAfter: string | undefined;
}
