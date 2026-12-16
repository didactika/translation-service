import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EngineCallStatus, ProcessStatus, ProcessType, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineClient } from "../engine/engine.client";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RoutedWorker } from "../queue/routed.worker";
import { JobFailureNotice } from "../requests/job-failure-notice";
import { OrderIntakeRunner } from "../requests/order-intake.runner";
import { RequestLedger } from "../requests/request-ledger";
import { AssemblyRunner } from "../translation/assembly.runner";
import { BlockRunner } from "../translation/block.runner";
import { PlanRunner } from "../translation/plan.runner";
import { RetentionRunner } from "./runners/retention.runner";
import type { CheckedOrderIntakeDetails } from "../../types/orders/order-intake.types";
import type { BlockJobDetails, RetentionCleanupDetails } from "../../types/queue/process-details.types";
import type { ProcessRoutes, ProcessUpdate } from "../../types/queue/process-queue.types";
import type { FailureBody } from "../../types/events/event.types";
import type { JobProgress } from "../../types/translation/job-progress.types";

const RETENTION_TARGETS: readonly RetentionCleanupDetails["target"][] = [
    "finished_job",
    "failed_job",
    "engine_call",
    "audit_entry",
    "message",
    "received_message",
    "metric",
    "result",
    "request",
];

/** The jobs whose failure fails a target language rather than the whole request. */
const TARGET_JOBS: ReadonlySet<ProcessType> = new Set([ProcessType.TRANSLATION_BLOCK, ProcessType.TRANSLATION_ASSEMBLY]);

/**
 * The background worker: the plan, blocks and assemblies of every translation
 * and the retention sweep. Blocks run twice as many at once as the engine has
 * slots, or `WORKER_CONCURRENCY` when it is set and smaller: the calls still
 * go to the engine only as many at a time as it has slots, and the other
 * blocks do their reading and writing meanwhile, so a slot never waits for
 * the database. Plans run up to `WORKER_PLAN_CONCURRENCY`.
 *
 * A job that ends in FAILED publishes `notification_generated` in the same
 * transaction that records the failure, and fails what it belongs to: a block
 * or an assembly fails its target language, a plan fails the whole request,
 * an order becomes a failed request. A job of a translation that ends SKIPPED
 * without saying why (`details.closedReason`) was given up on by the worker
 * after waiting as long as it allows, for an engine that never came back: it
 * fails what it belongs to with `engine_unavailable` in the same way, so
 * that no target language is left open with nothing to finish it.
 */
@Injectable()
export class ServiceWorker extends RoutedWorker {
    protected readonly name = "service-worker";

    protected readonly maxAttempts: number;

    protected readonly minIntervalMs: number;

    protected readonly maxIntervalMs: number;

    protected readonly routes: ProcessRoutes;

    private lastRetentionAt = 0;

    public constructor(
        queue: ProcessQueueService,
        private readonly config: ConfigService,
        private readonly notice: JobFailureNotice,
        private readonly ledger: RequestLedger,
        private readonly prisma: PrismaService,
        private readonly intake: OrderIntakeRunner,
        plan: PlanRunner,
        block: BlockRunner,
        assembly: AssemblyRunner,
        retention: RetentionRunner,
        engine: EngineClient,
    ) {
        super(queue);

        const cap = config.getOrThrow<number>("WORKER_CONCURRENCY");

        this.maxAttempts = config.getOrThrow<number>("WORKER_MAX_ATTEMPTS");
        this.minIntervalMs = config.getOrThrow<number>("WORKER_POLL_MIN_MS");
        this.maxIntervalMs = config.getOrThrow<number>("WORKER_POLL_MAX_MS");
        this.routes = {
            [ProcessType.ORDER_INTAKE]: { runner: intake, concurrency: 2 },
            [ProcessType.TRANSLATION_PLAN]: { runner: plan, concurrency: config.getOrThrow<number>("WORKER_PLAN_CONCURRENCY") },
            [ProcessType.TRANSLATION_BLOCK]: { runner: block, get concurrency() { return cap > 0 ? Math.min(cap, 2 * engine.slots) : 2 * engine.slots; } },
            [ProcessType.TRANSLATION_ASSEMBLY]: { runner: assembly, concurrency: 2 },
            [ProcessType.RETENTION_CLEANUP]: { runner: retention, concurrency: 1 },
        };
    }

    /**
     * Writes the result of a job; a job that ran out of attempts, or that the
     * worker gave up waiting on, also fails what it belongs to and raises an
     * alert, all in one transaction.
     *
     * @param process - The job.
     * @param update - What to write.
     */
    protected override async saveResult(process: ProcessQueue, update: ProcessUpdate): Promise<void> {
        const details = (update.details ?? process.details) as unknown as Partial<BlockJobDetails> & JobProgress;
        const gaveUp = update.status === ProcessStatus.SKIPPED && details.closedReason === undefined && (TARGET_JOBS.has(process.type) || process.type === ProcessType.TRANSLATION_PLAN);

        if (update.status !== ProcessStatus.FAILED && !gaveUp) {
            await super.saveResult(process, update);

            return;
        }

        if (process.type === ProcessType.ORDER_INTAKE) {
            await runTransaction(async () => {
                await super.saveResult(process, update);
                await this.intake.giveUp(details as unknown as CheckedOrderIntakeDetails, update.attempts);
            });

            return;
        }

        const failure: FailureBody = gaveUp
            ? { reason_code: "engine_unavailable", message: "The engine did not come back while the job waited for it.", retryable: true, attempts: update.attempts }
            : { reason_code: details.failureCode ?? "retries_exhausted", message: "The translation could not be completed after several attempts.", retryable: details.failureCode !== "translation_broken", attempts: update.attempts };

        await runTransaction(async () => {
            await super.saveResult(process, update);

            const callKey = EngineCallKeys.ofJob(process);

            if (callKey) await activeClient().engineCall.updateMany({ where: { callKey, status: { in: [EngineCallStatus.started, EngineCallStatus.retrying] } }, data: { status: EngineCallStatus.failed } });

            if (details.requestUuid && TARGET_JOBS.has(process.type) && details.language) {
                const request = await this.prisma.request.findUnique({ where: { uuid: details.requestUuid }, select: { uuid: true, reference: true } });

                if (request) await this.ledger.failTarget(request, details.language, failure);
            } else if (details.requestUuid && process.type === ProcessType.TRANSLATION_PLAN) {
                await this.ledger.fail(details.requestUuid, failure);
            }

            await this.notice.record(process.type, {
                ...(details.requestUuid ? { request_uuid: details.requestUuid } : {}),
                ...(details.language ? { target_language: details.language } : {}),
                ...(typeof details.index === "number" ? { block: details.index } : {}),
            }, failure.reason_code, update.attempts);
        });
    }

    /**
     * Queues the retention sweep every `RETENTION_INTERVAL_MS`.
     */
    protected override async onIdle(): Promise<void> {
        const every = this.config.getOrThrow<number>("RETENTION_INTERVAL_MS");

        if (Date.now() - this.lastRetentionAt < every) return;

        this.lastRetentionAt = Date.now();

        await this.queue.enqueueMany(ProcessType.RETENTION_CLEANUP, RETENTION_TARGETS.map((target) => ({ target })));
    }
}
