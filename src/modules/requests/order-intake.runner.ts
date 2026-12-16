import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessStatus, ProcessType, type ProcessQueue } from "@prisma/client";
import { runSavepoint, runTransaction } from "../../database/transaction-context";
import { ProcessQueueService } from "../queue/process-queue.service";
import { JobFailureNotice } from "./job-failure-notice";
import { RequestsService } from "./requests.service";
import type { AppliedOrder, CheckedOrderIntakeDetails } from "../../types/orders/order-intake.types";
import type { CancelTranslationOrder, TranslateContentOrder } from "../../types/requests/requests.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";

/** How many orders are applied in one batch at most. */
const BATCH = 100;

/**
 * `ORDER_INTAKE`: applies the orders the subscriber recorded, many at once.
 * The job claimed takes with it up to {@link BATCH} other orders waiting, in
 * the order of the queue, and applies them in one transaction: cancellations
 * first, so that an order canceled in the same batch is not started, then the
 * new requests.
 *
 * Each order is applied inside a savepoint of its own: one that fails is
 * rolled back alone, spends one attempt and comes back later, while every
 * other order of the batch is kept. An order that runs out of attempts is
 * given up on: a `translate_content` becomes a failed request with
 * `translation_failed`, and `notification_generated` is raised.
 */
@Injectable()
export class OrderIntakeRunner implements ProcessRunner {
    private readonly logger = new Logger(OrderIntakeRunner.name);

    private readonly maxAttempts: number;

    public constructor(
        config: ConfigService,
        private readonly requests: RequestsService,
        private readonly queue: ProcessQueueService,
        private readonly notice: JobFailureNotice,
    ) {
        this.maxAttempts = config.get<number>("WORKER_MAX_ATTEMPTS") ?? 10;
    }

    /**
     * Runs the job and the orders it takes along.
     *
     * @param process - The job claimed.
     * @returns How the order of the job went; the others are settled here.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const mine = await runTransaction(async () => {
            const others = await this.queue.lockAlong(ProcessType.ORDER_INTAKE, process.id, BATCH - 1);
            const jobs = [process, ...others].map((job) => ({ id: job.id, attempts: job.attempts, details: job.details as unknown as CheckedOrderIntakeDetails }));
            const ordered = [...jobs.filter((job) => job.details.name === "cancel_translation"), ...jobs.filter((job) => job.details.name !== "cancel_translation")];
            const applied: AppliedOrder[] = [];

            for (const job of ordered) applied.push(await this.apply(job));

            await this.settle(applied.filter((one) => one.id !== process.id));

            return applied.find((one) => one.id === process.id)!;
        }, { maxWait: 10_000, timeout: 120_000 });

        if (mine.error) return { id: process.id, result: "retry", error: mine.error, reason: "the order could not be applied" };

        return { id: process.id, result: "succeeded", reason: "order applied" };
    }

    /**
     * Applies one order inside a savepoint.
     *
     * @param job - The job of the order.
     * @returns How it went.
     */
    private async apply(job: Omit<AppliedOrder, "error">): Promise<AppliedOrder> {
        try {
            await runSavepoint(async () => {
                if (job.details.name === "cancel_translation") await this.requests.cancelOrder(job.details.order as unknown as CancelTranslationOrder);
                else await this.requests.submitOrder(job.details.order as unknown as TranslateContentOrder, job.details.problem ?? undefined);
            });

            return job;
        } catch (error) {
            this.logger.warn(`The order ${job.details.orderUuid} could not be applied: ${error instanceof Error ? error.message : String(error)}`);

            return { ...job, error: error instanceof Error ? error : new Error(String(error)) };
        }
    }

    /**
     * Settles the orders taken along: those applied are completed; one that
     * failed spends an attempt and, at the last one, is given up on.
     *
     * @param applied - The orders taken along, and how they went.
     */
    private async settle(applied: readonly AppliedOrder[]): Promise<void> {
        await this.queue.completeAlong(applied.filter((one) => !one.error).map((one) => one.id));

        for (const one of applied.filter((entry) => entry.error)) {
            const settled = await this.queue.retryAlong(one.id, `${one.error!.name}: ${one.error!.message}`, this.maxAttempts);

            if (settled?.status === ProcessStatus.FAILED) await this.giveUp(one.details, settled.attempts);
        }
    }

    /**
     * Gives up on an order that ran out of attempts.
     *
     * @param details - The order.
     * @param attempts - The attempts it spent.
     */
    public async giveUp(details: CheckedOrderIntakeDetails, attempts: number): Promise<void> {
        await runTransaction(async () => {
            try {
                await runSavepoint(async () => {
                    await this.requests.failOrder(details, { reason_code: "retries_exhausted", message: "The order could not be applied after several attempts.", retryable: true, attempts });
                });
            } catch (error) {
                this.logger.error(`The order ${details.orderUuid} could not be recorded as failed: ${error instanceof Error ? error.message : String(error)}`);
            }

            await this.notice.record(ProcessType.ORDER_INTAKE, { order_uuid: details.orderUuid, order: details.name }, "retries_exhausted", attempts);
        });
    }
}
