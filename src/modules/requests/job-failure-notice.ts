import { Injectable } from "@nestjs/common";
import type { ProcessType } from "@prisma/client";
import { EventOutbox } from "../events/event-outbox";

/**
 * Raises `notification_generated` (`translation_job_failed`, severity
 * `error`) for a job given up on, in the transaction of the caller, so that
 * the alert is published if and only if the failure is recorded.
 */
@Injectable()
export class JobFailureNotice {
    public constructor(private readonly outbox: EventOutbox) {}

    /**
     * Records the alert.
     *
     * @param jobType - The type of the job.
     * @param details - What the job was about: request, language, block or order.
     * @param reasonCode - Why it was given up on.
     * @param attempts - The attempts it spent.
     */
    public async record(jobType: ProcessType, details: Record<string, unknown>, reasonCode: string, attempts: number): Promise<void> {
        await this.outbox.record([{
            name: "notification_generated",
            body: {
                notification: {
                    kind: "translation_job_failed",
                    severity: "error",
                    details_version: 1,
                    details: { job_type: jobType, ...details, reason_code: reasonCode, attempts },
                },
            },
        }]);
    }
}
