import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BlockStatus, Prisma, RequestStatus, TargetStatus, type ProcessQueue, type Request, type Target } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import ContentParts from "../assembly/content-parts";
import { EventSizeError } from "../assembly/event-size.error";
import ContentUnitsBuilder from "../content/content-units";
import { EventOutbox } from "../events/event-outbox";
import { RequestLedger } from "../requests/request-ledger";
import EngineOutcomes from "./engine-outcomes";
import type { FailureBody, ServiceEvent } from "../../types/events/event.types";
import type { TargetJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { ClosedReason } from "../../types/translation/job-progress.types";
import type { Content, ReviewItem, RouteUsed, TranslatedContent } from "../../types/translation/translation.types";

/** The statuses a target is assembled from: `assembling`, or `translating` for a target whose blocks were done before the status existed. */
const ASSEMBLED_FROM: readonly TargetStatus[] = [TargetStatus.ASSEMBLING, TargetStatus.TRANSLATING];

/**
 * `TRANSLATION_ASSEMBLY`: once every block of a target language is done, puts
 * the translated units back into a content of the same kind as the one asked
 * for (texts, segments with their times, or the document in its format),
 * keeps it with its fingerprint and the units left for review (those whose
 * every translation came out broken), publishes `translation_completed` in as many
 * ordered parts as `EVENT_MAX_BYTES` needs, and closes the request when it was
 * the last open language. A language that fails does not hold back the others.
 *
 * Everything that can fail for good is worked out before anything is written:
 * a block whose translations do not match its units, or a result that does not
 * fit in events, fails the target at once instead of being tried again. Then
 * the result, the status `done`, the events and the close are written in one
 * transaction, and the blocks keep their rows without their texts.
 */
@Injectable()
export class AssemblyRunner implements ProcessRunner {
    private readonly retentionHours: number;

    private readonly eventMaxBytes: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
    ) {
        this.retentionHours = config.getOrThrow<number>("RESULT_RETENTION_HOURS");
        this.eventMaxBytes = config.getOrThrow<number>("EVENT_MAX_BYTES");
    }

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { requestUuid, language } = process.details as unknown as TargetJobDetails;
        const [request, target] = await Promise.all([
            this.prisma.request.findUnique({ where: { uuid: requestUuid } }),
            this.prisma.target.findUnique({ where: { requestUuid_language: { requestUuid, language } } }),
        ]);

        if (!request) return this.closed(process, "request_gone", "the request is gone");
        if (request.status !== RequestStatus.TRANSLATING || !request.content) return this.closed(process, "request_closed", `the request is ${request.status.toLowerCase()}`);
        if (!target || !ASSEMBLED_FROM.includes(target.status)) return this.closed(process, "target_closed", `the target is ${target?.status.toLowerCase() ?? "gone"}`);

        const blocks = await this.prisma.block.findMany({ where: { requestUuid, language }, orderBy: { index: "asc" }, select: { index: true, units: true, status: true, translations: true, broken: true, computeMs: true } });

        if (blocks.length < target.blocksTotal || blocks.some((block) => block.status !== BlockStatus.DONE)) {
            return { id: process.id, result: "notYet", reason: "some blocks are not done yet" };
        }

        const content = request.content as unknown as Content;
        const units = ContentUnitsBuilder.of(content, request.sourceLanguage);
        const texts = units.units.map((unit) => unit.text);
        const translated = new Set<number>();

        for (const block of blocks) {
            const positions = block.units as unknown as number[];
            const translations = (block.translations ?? []) as unknown as unknown[];

            if (translations.length !== positions.length || translations.some((text) => typeof text !== "string")) {
                return await this.fail(process, request, language, { reason_code: "translation_broken", message: `The block ${block.index} holds ${translations.length} translations for ${positions.length} units.`, retryable: false, attempts: process.attempts + 1 });
            }

            positions.forEach((position, at) => {
                texts[position] = translations[at] as string;
                translated.add(position);
            });
        }

        const review: ReviewItem[] = blocks.flatMap((block) => (block.broken ?? []) as unknown as number[]).sort((a, b) => a - b).map((index) => ({ index, reason: "broken" as const }));
        const kept = new Map(units.units.filter((unit) => unit.language !== language && !translated.has(unit.index)).map((unit) => [unit.index, unit.language] as const));
        const result = ContentUnitsBuilder.assemble(content, units, texts, kept);
        const fingerprint = ContentParts.fingerprint(result);
        const routes = (target.routes ?? []) as unknown as RouteUsed[];
        const shell = {
            request: RequestLedger.referenceOf(request),
            target: { language, routes, copied: target.copied, untranslated: target.untranslated, review, ...fingerprint, part: { index: 999_999, count: 999_999 } },
            metrics: { duration_ms: Date.now() - (request.startedAt ?? request.createdAt).getTime() },
        };
        let parts: ReturnType<typeof ContentParts.split>;

        try {
            parts = ContentParts.split(result, shell, this.eventMaxBytes);
        } catch (error) {
            if (!(error instanceof EventSizeError)) throw error;

            return await this.fail(process, request, language, { reason_code: "content_too_large", message: `The translation does not fit in events of EVENT_MAX_BYTES: ${error.message}.`, retryable: false, attempts: process.attempts + 1 });
        }

        const events: ServiceEvent[] = parts.map((part, index) => ({
            name: "translation_completed",
            body: { request: shell.request, target: { ...shell.target, part: { index, count: parts.length }, content: part }, metrics: shell.metrics },
        }));
        const done = await this.commit(target, result, fingerprint, routes, review, blocks.reduce((sum, block) => sum + (block.computeMs ?? 0), 0), events);

        if (!done) return this.closed(process, "target_closed", "the target was closed while it was assembled");

        return { id: process.id, result: "succeeded", reason: `${fingerprint.item_count} items in ${parts.length} parts` };
    }

    private async commit(target: Target, result: TranslatedContent, fingerprint: ReturnType<typeof ContentParts.fingerprint>, routes: RouteUsed[], review: ReviewItem[], computeMs: number, events: ServiceEvent[]): Promise<boolean> {
        const { requestUuid, language } = target;

        return await runTransaction(async () => {
            await this.ledger.lock(requestUuid);

            const count = await this.ledger.endTargets(requestUuid, [language], ASSEMBLED_FROM, TargetStatus.DONE, null);

            if (count === 0) return false;

            if (review.length > 0) await activeClient().target.update({ where: { requestUuid_language: { requestUuid, language } }, data: { review: review as unknown as Prisma.InputJsonValue } });

            /** Raw SQL because the result is kept until `RESULT_RETENTION_HOURS` from now by the clock of the database, which Prisma cannot stamp. */
            await activeClient().$executeRaw(Prisma.sql`
                INSERT INTO "translation"."result" ("request_uuid", "language", "content", "item_count", "sha256", "bytes", "routes", "compute_ms", "created_at", "expires_at")
                VALUES (${requestUuid}::uuid, ${language}, ${JSON.stringify(result)}::jsonb, ${fingerprint.item_count}, ${fingerprint.sha256}, ${fingerprint.bytes},
                        ${JSON.stringify(routes)}::jsonb, ${computeMs}, now(), now() + make_interval(hours => ${this.retentionHours}))`);
            await activeClient().block.updateMany({ where: { requestUuid, language }, data: { items: Prisma.DbNull, translations: Prisma.DbNull } });
            await this.outbox.record(events);
            await this.ledger.closeIfDone(requestUuid);

            return true;
        });
    }

    private async fail(process: ProcessQueue, request: Pick<Request, "uuid" | "reference">, language: string, failure: FailureBody): Promise<ProcessOutcome> {
        await this.ledger.failTarget(request, language, failure);

        return this.closed(process, "target_failed", `the target failed: ${failure.reason_code}`);
    }

    private closed(process: ProcessQueue, closedReason: ClosedReason, reason: string): ProcessOutcome {
        return { id: process.id, result: "skipped", reason, newDetails: EngineOutcomes.details({ ...(process.details as unknown as TargetJobDetails), closedReason }) };
    }
}
