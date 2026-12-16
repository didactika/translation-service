/**
 * A translated content that cannot be cut into events of `EVENT_MAX_BYTES`:
 * one of its items, or the envelope alone, is larger than an event. Trying
 * again gives the same content and the same error, so it fails its target
 * language at once.
 */
export class EventSizeError extends Error {
    /**
     * @param detail - What does not fit.
     */
    public constructor(detail: string) {
        super(detail);
        this.name = "EventSizeError";
    }
}
