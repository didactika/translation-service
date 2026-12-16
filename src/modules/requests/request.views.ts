import type { Request, Result, Target } from "@prisma/client";
import ContentParts from "../assembly/content-parts";
import type { HistoryEntry } from "../../types/requests/request-ledger.types";
import type { FailureBody } from "../../types/events/event.types";
import type { ReviewItem, RouteUsed, SegmentItem, TextItem, TranslatedContent } from "../../types/translation/translation.types";
import type { ResultView, TargetView, TranslationView } from "../../types/requests/requests.types";

/** Turns rows into what the API answers. */
export default class RequestViews {
    /**
     * A request as the API shows it.
     *
     * @param request - The row.
     * @param targets - Its target languages.
     * @returns The view.
     */
    public static translation(request: Request, targets: readonly Target[]): TranslationView {
        return {
            uuid: request.uuid,
            reference: request.reference,
            priority: request.priority,
            source: request.source,
            status: request.status.toLowerCase(),
            waiting_for: request.waitingFor,
            source_language: request.sourceLanguage,
            kind: request.kind,
            units: request.unitCount,
            characters: request.characters,
            targets: targets.map((target) => RequestViews.target(target)),
            failure: (request.failure ?? null) as unknown as FailureBody | null,
            history: request.history as unknown as HistoryEntry[],
            created_at: request.createdAt.toISOString(),
            started_at: request.startedAt?.toISOString() ?? null,
            finished_at: request.finishedAt?.toISOString() ?? null,
        };
    }

    /**
     * A target language as the API shows it.
     *
     * @param target - The row.
     * @returns The view.
     */
    public static target(target: Target): TargetView {
        return {
            language: target.language,
            status: target.status.toLowerCase(),
            blocks: { total: target.blocksTotal, done: target.blocksDone },
            copied: target.copied,
            untranslated: target.untranslated,
            review: (target.review ?? []) as unknown as ReviewItem[],
            routes: (target.routes ?? []) as unknown as RouteUsed[],
            failure: (target.failure ?? null) as unknown as FailureBody | null,
            finished_at: target.finishedAt?.toISOString() ?? null,
        };
    }

    /**
     * A result as the API gives it in JSON, its items with their keys in the
     * canonical order of the fingerprint.
     *
     * @param request - The request.
     * @param target - The target language.
     * @param result - Its result.
     * @returns The view.
     */
    public static result(request: Request, target: Target, result: Result): ResultView {
        const content = result.content as unknown as TranslatedContent;
        const canonical: TranslatedContent = content.type === "document"
            ? content
            : content.type === "segments"
                ? { type: "segments", items: content.items.map((item) => ContentParts.canonical<SegmentItem>(item)) }
                : { type: "texts", items: content.items.map((item) => ContentParts.canonical<TextItem>(item)) };

        return {
            request: { uuid: request.uuid, reference: request.reference },
            target: {
                language: result.language,
                routes: result.routes as unknown as RouteUsed[],
                copied: target.copied,
                untranslated: target.untranslated,
                review: (target.review ?? []) as unknown as ReviewItem[],
                item_count: result.itemCount,
                sha256: result.sha256,
                bytes: result.bytes,
                content: canonical,
            },
            metrics: { compute_ms: result.computeMs },
            expires_at: result.expiresAt.toISOString(),
        };
    }
}
