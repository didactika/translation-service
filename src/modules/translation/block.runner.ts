import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BlockStatus, Prisma, ProcessType, RequestStatus, TargetStatus, WaitingFor, type Block, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import ContentUnitsBuilder from "../content/content-units";
import { EngineClient } from "../engine/engine.client";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import EngineCallKeys from "../engine/engine-call-keys";
import QueuePriority from "../requests/queue-priority";
import EngineOutcomes from "./engine-outcomes";
import type { EngineItem, EngineTranslation } from "../../types/engine/engine.types";
import type { BlockJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { EngineWaitPolicy } from "../../types/translation/engine-outcomes.types";
import type { ClosedReason, JobProgress } from "../../types/translation/job-progress.types";
import type { Content } from "../../types/translation/translation.types";

/** The few columns of a request a block needs. */
const REQUEST_COLUMNS = { uuid: true, reference: true, status: true, source: true, priority: true, sourceLanguage: true, kind: true, unitCount: true, startedAt: true } as const;

/**
 * `TRANSLATION_BLOCK`: sends the items of one block to the engine, by the
 * route of their pair, and keeps the translations. Blocks are independent:
 * they run in any order, on any worker. A block reads its own row, which
 * holds the items the plan wrote, and a few columns of its request; never the
 * content. The first block of a request publishes `translation_started`; the
 * last block of a target language moves it to `assembling` and queues its
 * assembly.
 *
 * An answer of the engine is kept when it has one translation per item. The
 * items the engine says came out broken, after it tried them twice, are kept
 * as it left them (empty, or the source when it is a single short word) and
 * their positions are written on the block, so that the assembly lists them
 * for review instead of failing the whole language for a few units. A short
 * answer, or a blank translation the engine did not report, is asked again,
 * spending an attempt, up to `BLOCK_BROKEN_RETRIES` times; then the target
 * language fails with `translation_broken`.
 */
@Injectable()
export class BlockRunner implements ProcessRunner {
    private readonly policy: EngineWaitPolicy;

    private readonly brokenRetries: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {
        this.policy = { outageGraceMs: config.getOrThrow<number>("ENGINE_UNAVAILABLE_GRACE_MS"), notResidentLimit: config.getOrThrow<number>("ENGINE_NOT_RESIDENT_LIMIT") };
        this.brokenRetries = config.getOrThrow<number>("BLOCK_BROKEN_RETRIES");
    }

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const details = process.details as unknown as BlockJobDetails & JobProgress;
        const { requestUuid, language, index } = details;
        const [request, target, block] = await Promise.all([
            this.prisma.request.findUnique({ where: { uuid: requestUuid }, select: REQUEST_COLUMNS }),
            this.prisma.target.findUnique({ where: { requestUuid_language: { requestUuid, language } }, select: { status: true } }),
            this.prisma.block.findUnique({ where: { requestUuid_language_index: { requestUuid, language, index } } }),
        ]);

        if (!request) return this.closed(process, "request_gone", "the request is gone");
        if (request.status !== RequestStatus.TRANSLATING) return this.closed(process, "request_closed", `the request is ${request.status.toLowerCase()}`);
        if (!target || target.status !== TargetStatus.TRANSLATING) return this.closed(process, "target_closed", `the target is ${target?.status.toLowerCase() ?? "gone"}`);
        if (!block) return this.closed(process, "block_gone", "the block no longer exists");
        if (block.status === BlockStatus.DONE) return { id: process.id, result: "succeeded", reason: "already done" };

        await this.markStarted(request);

        const timed = request.kind === "segments";
        const items = (block.items as unknown as EngineItem[] | null) ?? await this.itemsFromContent(block);
        const started = Date.now();
        let answer: EngineTranslation;

        await this.prisma.block.updateMany({ where: { requestUuid, language, index, status: BlockStatus.PENDING }, data: { status: BlockStatus.TRANSLATING } });

        try {
            answer = await this.engine.translate(block.source, language, timed ? "segments" : "texts", items, EngineCallKeys.block(requestUuid, language, index));
        } catch (error) {
            const verdict = EngineOutcomes.judge(process, error, this.policy);

            if (verdict.action === "fail") {
                await this.ledger.failTarget(request, language, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

                return this.closed(process, "target_failed", `the target failed: ${verdict.code}`);
            }

            await this.prisma.block.updateMany({ where: { requestUuid, language, index, status: BlockStatus.TRANSLATING }, data: { status: BlockStatus.PENDING } });

            if (verdict.action === "wait") await this.ledger.waiting(requestUuid, verdict.waitingFor);

            return verdict.outcome;
        }

        const problem = BlockRunner.problemOf(items, answer, timed);

        if (problem) return await this.broken(process, request, problem);

        await this.save(request, block, answer, Date.now() - started);

        return { id: process.id, result: "succeeded", reason: `${answer.items.length} items` };
    }

    /**
     * What is wrong with an answer of the engine, if anything: fewer or more
     * translations than items, a translation that is not text, items the
     * engine says came out broken, or a text given blank for a text that is not.
     *
     * @param items - The items sent.
     * @param answer - The answer.
     * @param timed - Whether the items are timed segments, whose sentences the engine shares out and may leave a segment blank.
     * @returns The problem, or null when the answer can be kept.
     */
    public static problemOf(items: readonly EngineItem[], answer: EngineTranslation, timed: boolean): string | null {
        if (!Array.isArray(answer.items) || answer.items.length !== items.length) return `the engine gave ${Array.isArray(answer.items) ? answer.items.length : 0} translations for ${items.length} items`;
        if (answer.items.some((text) => typeof text !== "string")) return "the engine gave a translation that is not text";

        const broken = BlockRunner.brokenOf(answer, items.length);

        if (broken === null) return `${answer.broken} translations came out broken`;
        if (!timed && answer.items.some((text, at) => text.trim() === "" && items[at]!.text.trim() !== "" && !broken.has(at))) return "the engine gave a blank translation for a text that is not blank";

        return null;
    }

    /**
     * The positions of the items the engine reports broken: none when it
     * reports none, or null when it reports some without naming them (an
     * engine older than `broken_items`) or names positions out of range, and
     * the answer cannot be kept.
     *
     * @param answer - The answer.
     * @param count - How many items were sent.
     * @returns The positions, or null.
     */
    public static brokenOf(answer: EngineTranslation, count: number): Set<number> | null {
        const named = answer.broken_items ?? [];

        if ((answer.broken ?? 0) === 0 && named.length === 0) return new Set();
        if (named.length !== (answer.broken ?? 0)) return null;
        if (named.some((at) => !Number.isInteger(at) || at < 0 || at >= count)) return null;

        return new Set(named);
    }

    private async broken(process: ProcessQueue, request: Pick<Request, "uuid" | "reference">, problem: string): Promise<ProcessOutcome> {
        const details = process.details as unknown as BlockJobDetails & JobProgress;
        const brokenAnswers = (details.brokenAnswers ?? 0) + 1;

        await this.prisma.block.updateMany({ where: { requestUuid: details.requestUuid, language: details.language, index: details.index, status: BlockStatus.TRANSLATING }, data: { status: BlockStatus.PENDING } });

        if (brokenAnswers > this.brokenRetries) {
            await this.ledger.failTarget(request, details.language, { reason_code: "translation_broken", message: `The block ${details.index} could not be translated: ${problem}, ${brokenAnswers} times.`, retryable: false, attempts: process.attempts + 1 });

            return this.closed(process, "target_failed", "the target failed: translation_broken");
        }

        return { id: process.id, result: "retry", reason: "translation_broken", error: new Error(`The answer of the engine was not kept: ${problem}`), newDetails: EngineOutcomes.details({ ...details, brokenAnswers, failureCode: "translation_broken" }) };
    }

    /**
     * The items of a block planned before the plan wrote them on the block:
     * read from the content of the request, as earlier versions did.
     *
     * @param block - The block.
     * @returns Its items.
     */
    private async itemsFromContent(block: Block): Promise<EngineItem[]> {
        const request = await this.prisma.request.findUniqueOrThrow({ where: { uuid: block.requestUuid }, select: { content: true, sourceLanguage: true, kind: true } });
        const { units } = ContentUnitsBuilder.of(request.content as unknown as Content, request.sourceLanguage);

        return (block.units as unknown as number[]).map((position) => {
            const unit = units[position]!;

            return request.kind === "segments" ? { start_ms: unit.start_ms!, end_ms: unit.end_ms!, text: unit.text } : { text: unit.text };
        });
    }

    private async markStarted(request: Pick<Request, "uuid" | "reference" | "startedAt" | "sourceLanguage" | "kind" | "unitCount">): Promise<void> {
        if (request.startedAt) return;

        await runTransaction(async () => {
            /** Raw SQL because `started_at` is stamped by the clock of the database, which Prisma cannot do. */
            const count = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "translation"."request" SET "started_at" = now(), "updated_at" = now() WHERE "uuid" = ${request.uuid}::uuid AND "started_at" IS NULL`);

            if (count === 0) return;

            const targets = await activeClient().target.findMany({ where: { requestUuid: request.uuid }, select: { language: true }, orderBy: { language: "asc" } });

            await this.outbox.record([{
                name: "translation_started",
                body: {
                    request: RequestLedger.referenceOf(request),
                    translation: { source_language: request.sourceLanguage, target_languages: targets.map((target) => target.language), kind: request.kind, units: request.unitCount },
                },
            }]);
        });
    }

    private async save(request: Pick<Request, "uuid" | "source" | "priority">, block: Block, answer: EngineTranslation, computeMs: number): Promise<void> {
        const { requestUuid, language, index } = block;
        const positions = block.units as unknown as number[];
        const broken = [...(BlockRunner.brokenOf(answer, positions.length) ?? [])].sort((a, b) => a - b).map((at) => positions[at]!);

        await runTransaction(async () => {
            await this.ledger.lock(requestUuid);

            /** Raw SQL because `done_at` is stamped by the clock of the database, which Prisma cannot do. */
            const count = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "translation"."block"
                SET "status" = 'DONE'::"translation"."BlockStatus", "translations" = ${JSON.stringify(answer.items)}::jsonb, "broken" = ${JSON.stringify(broken)}::jsonb,
                    "route" = ${JSON.stringify(answer.route)}::jsonb, "compute_ms" = ${computeMs}, "done_at" = now()
                WHERE "request_uuid" = ${requestUuid}::uuid AND "language" = ${language} AND "index" = ${index}
                  AND "status" IN ('PENDING'::"translation"."BlockStatus", 'TRANSLATING'::"translation"."BlockStatus")`);

            if (count === 0) return;

            const updated = await activeClient().target.update({ where: { requestUuid_language: { requestUuid, language } }, data: { blocksDone: { increment: 1 } } });

            if (updated.blocksDone >= updated.blocksTotal && updated.status === TargetStatus.TRANSLATING) {
                await activeClient().target.update({ where: { requestUuid_language: { requestUuid, language } }, data: { status: TargetStatus.ASSEMBLING } });
                await this.queue.enqueue(ProcessType.TRANSLATION_ASSEMBLY, { requestUuid, language }, { priority: QueuePriority.of(request) });
            }

            await this.ledger.waiting(requestUuid, WaitingFor.none);
        });
    }

    private closed(process: ProcessQueue, closedReason: ClosedReason, reason: string): ProcessOutcome {
        return { id: process.id, result: "skipped", reason, newDetails: EngineOutcomes.details({ ...(process.details as unknown as BlockJobDetails), closedReason }) };
    }
}
