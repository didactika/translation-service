/** A character PostgreSQL cannot keep in `text` or `jsonb`: NUL, or half of a surrogate pair. */
const UNSTORABLE = new RegExp(`${String.fromCharCode(0)}|[\\uD800-\\uDBFF](?![\\uDC00-\\uDFFF])|(?<![\\uD800-\\uDBFF])[\\uDC00-\\uDFFF]`);

/** The same, every occurrence. */
const UNSTORABLE_ALL = new RegExp(UNSTORABLE.source, "g");

/** What an unstorable character becomes. */
const REPLACEMENT_CHARACTER = "\uFFFD";

/**
 * Finds and replaces the characters a database cannot store. PostgreSQL refuses
 * NUL in `text` and in `jsonb`, and a lone half of a surrogate pair in `jsonb`;
 * JSON can carry both (`\u0000`, `\ud800`), so a body that validates against
 * its schema can still make every statement that stores it fail.
 */
export default class StorableTextUtils {
    /**
     * Whether every string inside a value can be stored.
     *
     * @param value - Any value read from JSON.
     * @returns `false` when a string, or a key, holds NUL or a lone surrogate.
     */
    public static isStorable(value: unknown): boolean {
        if (typeof value === "string") return !UNSTORABLE.test(value);
        if (Array.isArray(value)) return value.every((item) => StorableTextUtils.isStorable(item));
        if (value !== null && typeof value === "object") {
            return Object.entries(value).every(([key, item]) => !UNSTORABLE.test(key) && StorableTextUtils.isStorable(item));
        }

        return true;
    }

    /**
     * The same value with every unstorable character replaced by U+FFFD.
     *
     * @param value - Any value read from JSON.
     * @returns A copy that can be stored.
     */
    public static sanitize<T>(value: T): T {
        if (typeof value === "string") return value.replace(UNSTORABLE_ALL, REPLACEMENT_CHARACTER) as T;
        if (Array.isArray(value)) return value.map((item: unknown) => StorableTextUtils.sanitize(item)) as T;
        if (value !== null && typeof value === "object") {
            return Object.fromEntries(Object.entries(value).map(([key, item]) => [StorableTextUtils.sanitize(key), StorableTextUtils.sanitize(item)])) as T;
        }

        return value;
    }
}
