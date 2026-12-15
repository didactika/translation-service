import { Injectable } from "@nestjs/common";
import { BlockStatus, ProcessType, RequestStatus, TargetStatus, type Prisma, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import ContentUnitsBuilder from "../content/content-units";
import { EngineClient } from "../engine/engine.client";
import type { EngineItem, EngineTranslation } from "../../types/engine/engine.types";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import EngineCallKeys from "../engine/engine-call-keys";
import QueuePriority from "../requests/queue-priority";
import EngineOutcomes from "./engine-outcomes";
import type { BlockJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { Content } from "../../types/translation/translation.types";

/**
 * `TRANSLATION_BLOCK`: sends the units of one block to the engine, by the
 * route of their pair, and keeps the translations. Blocks are independent:
 * they run in any order, on any worker. The first block of a request
 * publishes `translation_started`; the last block of a target language queues
 * its assembly.
 */
@Injectable()
export class BlockRunner implements ProcessRunner {
    public constructor(
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {}

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { requestUuid, language, index } = process.details as unknown as BlockJobDetails;
        const [request, target, block] = await Promise.all([
            this.prisma.request.findUnique({ where: { uuid: requestUuid }, include: { targets: { select: { language: true } } } }),
            this.prisma.target.findUnique({ where: { requestUuid_language: { requestUuid, language } } }),
            this.prisma.block.findUnique({ where: { requestUuid_language_index: { requestUuid, language, index } } }),
        ]);

        if (!request || request.status !== RequestStatus.TRANSLATING || !request.content) return { id: process.id, result: "skipped", reason: `the request is ${request?.status.toLowerCase() ?? "gone"}` };
        if (!target || target.status !== TargetStatus.TRANSLATING) return { id: process.id, result: "skipped", reason: `the target is ${target?.status.toLowerCase() ?? "gone"}` };
        if (!block) return { id: process.id, result: "skipped", reason: "the block no longer exists" };
        if (block.status === BlockStatus.DONE) return { id: process.id, result: "succeeded", reason: "already done" };

        await this.markStarted(request, request.targets.map((one) => one.language));

        const { units } = ContentUnitsBuilder.of(request.content as unknown as Content, request.sourceLanguage);
        const timed = request.kind === "segments";
        const items: EngineItem[] = (block.units as unknown as number[]).map((position) => {
            const unit = units[position]!;

            return timed ? { start_ms: unit.start_ms!, end_ms: unit.end_ms!, text: unit.text } : { text: unit.text };
        });
        const started = Date.now();
        let answer: EngineTranslation;

        try {
            answer = await this.engine.translate(block.source, language, timed ? "segments" : "texts", items, EngineCallKeys.block(requestUuid, language, index));
        } catch (error) {
            const verdict = EngineOutcomes.judge(process, error);

            if (verdict.action !== "fail") return verdict.outcome;

            await this.ledger.failTarget(request, language, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

            return { id: process.id, result: "skipped", reason: `the target failed: ${verdict.code}` };
        }

        await this.save(request, language, index, answer, Date.now() - started);

        return { id: process.id, result: "succeeded", reason: `${answer.items.length} items` };
    }

    private async markStarted(request: Request, targets: readonly string[]): Promise<void> {
        if (request.startedAt) return;

        await runTransaction(async () => {
            const { count } = await activeClient().request.updateMany({ where: { uuid: request.uuid, startedAt: null }, data: { startedAt: new Date() } });

            if (count === 0) return;

            await this.outbox.record([{
                name: "translation_started",
                body: {
                    request: RequestLedger.referenceOf(request),
                    translation: { source_language: request.sourceLanguage, target_languages: [...targets].sort(), kind: request.kind, units: request.unitCount },
                },
            }]);
        });
    }

    private async save(request: Request, language: string, index: number, answer: EngineTranslation, computeMs: number): Promise<void> {
        await runTransaction(async () => {
            const { count } = await activeClient().block.updateMany({
                where: { requestUuid: request.uuid, language, index, status: BlockStatus.PENDING },
                data: {
                    status: BlockStatus.DONE,
                    translations: answer.items as unknown as Prisma.InputJsonValue,
                    route: answer.route as unknown as Prisma.InputJsonValue,
                    computeMs,
                    doneAt: new Date(),
                },
            });

            if (count === 0) return;

            const updated = await activeClient().target.update({ where: { requestUuid_language: { requestUuid: request.uuid, language } }, data: { blocksDone: { increment: 1 } } });

            if (updated.blocksDone >= updated.blocksTotal && updated.status === TargetStatus.TRANSLATING) {
                await this.queue.enqueue(ProcessType.TRANSLATION_ASSEMBLY, { requestUuid: request.uuid, language }, { priority: QueuePriority.of(request) });
            }
        });
    }
}
