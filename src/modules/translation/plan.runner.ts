import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessType, RequestStatus, TargetStatus, WaitingFor, type Prisma, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import BlockPlanner from "../content/block-planner";
import ContentUnitsBuilder from "../content/content-units";
import { EngineClient } from "../engine/engine.client";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import QueuePriority from "../requests/queue-priority";
import EngineOutcomes from "./engine-outcomes";
import type { EngineItem, EngineRoute } from "../../types/engine/engine.types";
import type { RequestJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { ClosedReason, JobProgress } from "../../types/translation/job-progress.types";
import type { EngineWaitPolicy } from "../../types/translation/engine-outcomes.types";
import type { Content, Unit } from "../../types/translation/translation.types";
import type { TargetPlan } from "../../types/translation/plan.types";

/**
 * `TRANSLATION_PLAN`: for every target language and every source language of
 * the content, finds the route of the engine; sets aside what is already in the
 * target language (copied) and what is in a secondary language without a route
 * (left as it is); cuts the rest into blocks of one source language, writes
 * each block with the items it sends to the engine, and queues one job per
 * block. A target language with no route from the main language fails at once
 * with `pair_unsupported`; one with nothing to translate goes straight to its
 * assembly. While the engine cannot be read, the request says it waits for it.
 */
@Injectable()
export class PlanRunner implements ProcessRunner {
    private readonly blockUnits: number;

    private readonly policy: EngineWaitPolicy;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly queue: ProcessQueueService,
    ) {
        this.blockUnits = config.getOrThrow<number>("BLOCK_UNITS");
        this.policy = { outageGraceMs: config.getOrThrow<number>("ENGINE_UNAVAILABLE_GRACE_MS"), notResidentLimit: config.getOrThrow<number>("ENGINE_NOT_RESIDENT_LIMIT") };
    }

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const details = process.details as unknown as RequestJobDetails;
        const request = await this.prisma.request.findUnique({ where: { uuid: details.requestUuid }, include: { targets: true } });

        if (!request || !request.content) return this.closed(process, request ? "request_closed" : "request_gone", "the request no longer exists or is closed");
        if (request.status !== RequestStatus.QUEUED && request.status !== RequestStatus.PLANNING) return this.closed(process, "request_closed", `the request is ${request.status.toLowerCase()}`);

        if (request.status === RequestStatus.QUEUED) await this.ledger.move(request.uuid, [RequestStatus.QUEUED], RequestStatus.PLANNING);

        let routes: EngineRoute[];

        try {
            routes = (await this.engine.routes()).routes;
        } catch (error) {
            const verdict = EngineOutcomes.judge(process, error, this.policy);

            if (verdict.action === "wait") await this.ledger.waiting(request.uuid, verdict.waitingFor);
            if (verdict.action !== "fail") return verdict.outcome;

            await this.ledger.fail(request.uuid, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

            return this.closed(process, "request_failed", `the request failed: ${verdict.code}`);
        }

        const { units } = ContentUnitsBuilder.of(request.content as unknown as Content, request.sourceLanguage);
        const plans = request.targets.filter((target) => target.status === TargetStatus.PENDING).map((target) => this.planTarget(request, target.language, units, routes));

        return await this.commit(process, request, units, plans);
    }

    private planTarget(request: Request, language: string, units: readonly Unit[], routes: readonly EngineRoute[]): TargetPlan {
        const route = (source: string): EngineRoute | undefined => routes.find((one) => one.source === source && one.target === language);
        const translatable = units.filter((unit) => unit.language !== language && route(unit.language));
        const copied = units.filter((unit) => unit.language === language).length;
        const untranslated = units.length - copied - translatable.length;
        const unsupported = request.sourceLanguage !== language && !route(request.sourceLanguage) && units.some((unit) => unit.language === request.sourceLanguage);
        const sources = [...new Set(translatable.map((unit) => unit.language))].sort();

        return {
            language,
            blocks: unsupported ? [] : BlockPlanner.plan(translatable, request.kind === "segments", this.blockUnits),
            copied,
            untranslated,
            routes: sources.map((source) => ({ source, model: route(source)!.model, score: route(source)!.score })),
            unsupported,
        };
    }

    private async commit(process: ProcessQueue, request: Request, units: readonly Unit[], plans: readonly TargetPlan[]): Promise<ProcessOutcome> {
        const priority = QueuePriority.of(request);
        const timed = request.kind === "segments";
        const itemOf = (position: number): EngineItem => {
            const unit = units[position]!;

            return timed ? { start_ms: unit.start_ms!, end_ms: unit.end_ms!, text: unit.text } : { text: unit.text };
        };
        const planned = await runTransaction(async () => {
            await this.ledger.lock(request.uuid);

            const moved = await this.ledger.move(request.uuid, [RequestStatus.PLANNING], RequestStatus.TRANSLATING, { waitingFor: WaitingFor.none });

            if (!moved) return false;

            for (const plan of plans) {
                if (plan.unsupported) continue;

                await activeClient().target.update({
                    where: { requestUuid_language: { requestUuid: request.uuid, language: plan.language } },
                    data: {
                        status: plan.blocks.length > 0 ? TargetStatus.TRANSLATING : TargetStatus.ASSEMBLING,
                        blocksTotal: plan.blocks.length,
                        blocksDone: 0,
                        copied: plan.copied,
                        untranslated: plan.untranslated,
                        routes: plan.routes as unknown as Prisma.InputJsonValue,
                    },
                });
                await activeClient().block.createMany({
                    data: plan.blocks.map((block) => ({
                        requestUuid: request.uuid,
                        language: plan.language,
                        index: block.index,
                        source: block.source,
                        units: block.units as unknown as Prisma.InputJsonValue,
                        items: block.units.map(itemOf) as unknown as Prisma.InputJsonValue,
                    })),
                });

                if (plan.blocks.length > 0) {
                    await this.queue.enqueueMany(ProcessType.TRANSLATION_BLOCK, plan.blocks.map((block) => ({ requestUuid: request.uuid, language: plan.language, index: block.index })), { priority });
                } else {
                    await this.queue.enqueue(ProcessType.TRANSLATION_ASSEMBLY, { requestUuid: request.uuid, language: plan.language }, { priority });
                }
            }

            for (const plan of plans.filter((one) => one.unsupported)) {
                await this.ledger.failTarget(request, plan.language, {
                    reason_code: "pair_unsupported",
                    message: `No route translates ${request.sourceLanguage} into ${plan.language}.`,
                    retryable: false,
                    attempts: process.attempts + 1,
                });
            }

            return true;
        });

        if (!planned) return this.closed(process, "request_closed", "the request was closed while it was planned");

        return { id: process.id, result: "succeeded", reason: plans.map((plan) => `${plan.language}: ${plan.unsupported ? "unsupported" : `${plan.blocks.length} blocks`}`).join(", ") };
    }

    private closed(process: ProcessQueue, closedReason: ClosedReason, reason: string): ProcessOutcome {
        const details: RequestJobDetails & JobProgress = { ...(process.details as unknown as RequestJobDetails), closedReason };

        return { id: process.id, result: "skipped", reason, newDetails: EngineOutcomes.details(details) };
    }
}
