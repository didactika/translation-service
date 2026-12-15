import { ProcessType, type ProcessQueue } from "@prisma/client";
import type { BlockJobDetails } from "../../types/queue/process-details.types";

/**
 * The key of each call to the engine in `operations.engine_call`: one row per
 * call the service means to make, whatever how many times it is tried, so a
 * retry updates its row instead of adding one.
 */
export default class EngineCallKeys {
    /**
     * The translation of one block of a request into one language.
     *
     * @param requestUuid - The request.
     * @param language - The target language.
     * @param index - The block.
     * @returns The key.
     */
    public static block(requestUuid: string, language: string, index: number): string {
        return `translate:${requestUuid}:${language}:${index}`;
    }

    /**
     * An immediate translation asked for through the API: one call, never retried.
     *
     * @param uuid - A new identifier of the call.
     * @returns The key.
     */
    public static immediate(uuid: string): string {
        return `immediate:${uuid}`;
    }

    /**
     * The keys of every call of a request, or of one of its target languages, to close them when it ends.
     *
     * @param requestUuid - The request.
     * @param language - The target language, or every one.
     * @returns A filter on `call_key`.
     */
    public static of(requestUuid: string, language?: string): { callKey: { startsWith: string } } {
        return { callKey: { startsWith: language ? `translate:${requestUuid}:${language}:` : `translate:${requestUuid}:` } };
    }

    /**
     * The key of the call a job makes.
     *
     * @param process - The job.
     * @returns The key, or null when the job calls nothing of the engine.
     */
    public static ofJob(process: ProcessQueue): string | null {
        if (process.type !== ProcessType.TRANSLATION_BLOCK) return null;

        const { requestUuid, language, index } = process.details as unknown as BlockJobDetails;

        return EngineCallKeys.block(requestUuid, language, index);
    }
}
