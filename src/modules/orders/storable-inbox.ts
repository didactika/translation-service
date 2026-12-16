import type { ConsumeClaimRequest, ConsumerEventStore } from "@resilientmq/core";
import StorableTextUtils from "../../shared/utils/storable-text.utils";

/**
 * The inbox of the messaging library, made to keep any message. The library
 * writes every delivery to its inbox, as JSON, before any handler sees it; a
 * message with NUL or half of a surrogate pair in a string makes that write
 * fail, and the message would be redelivered until it reaches the dead-letter
 * queue with nobody told. This store writes a copy of such a message with
 * those characters replaced by U+FFFD, and leaves the message itself as it
 * came, so that its signature is checked on what was signed and the handler
 * finds the problem and answers it with `translation_failed`.
 */
export class StorableInbox {
    /**
     * The store, writing only what it can keep.
     *
     * @param store - The inbox store of the connector.
     * @returns A store that behaves as `store` in everything else.
     */
    public static over<T extends ConsumerEventStore>(store: T): T {
        const storable = Object.create(store) as T;

        storable.claimConsumeEvent = async (request: ConsumeClaimRequest) => {
            const { event } = request;

            if (StorableTextUtils.isStorable(event.payload) && StorableTextUtils.isStorable(event.properties ?? null)) return await store.claimConsumeEvent(request);

            return await store.claimConsumeEvent({ ...request, event: { ...event, payload: StorableTextUtils.sanitize(event.payload), ...(event.properties ? { properties: StorableTextUtils.sanitize(event.properties) } : {}) } });
        };

        return storable;
    }
}
