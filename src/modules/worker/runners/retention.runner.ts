import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../../database/prisma.service";
import type { RetentionCleanupDetails } from "../../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../../types/queue/process-queue.types";

const BATCH = 5000;

/**
 * Deletes what has passed its retention, one target per job, in batches so that
 * no statement holds a large lock: finished jobs, calls to the engine not
 * changed for `RETENTION_ENGINE_CALL_DAYS`, audit lines, published,
 * abandoned and received messages, metrics, results past their `expires_at`
 * and finished requests past `RETENTION_REQUEST_DAYS`.
 */
@Injectable()
export class RetentionRunner implements ProcessRunner {
    public constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
    ) {}

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went, with how many rows went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { target } = process.details as unknown as RetentionCleanupDetails;
        let removed = 0;

        for (;;) {
            const count = await this.prisma.$executeRaw(this.statement(target));

            removed += count;

            if (count < BATCH) break;
        }

        return { id: process.id, result: "succeeded", reason: `${removed} rows removed` };
    }

    /**
     * The statement that deletes one batch of a target. Raw SQL because Prisma
     * cannot limit a deletion, and an unlimited one on a large table would hold
     * its lock for minutes; every name is schema-qualified, and every
     * condition is one an index of its table answers (the tables of the
     * messaging library are read within the namespace of the service, which
     * leads each of their indexes).
     *
     * @param target - The target.
     * @returns The statement.
     */
    private statement(target: RetentionCleanupDetails["target"]): Prisma.Sql {
        const days = (name: string): Prisma.Sql => Prisma.sql`now() - make_interval(days => ${this.config.getOrThrow<number>(name)})`;
        const namespace = this.config.getOrThrow<string>("EVENT_NAMESPACE");

        switch (target) {
            case "finished_job":
                return Prisma.sql`DELETE FROM "operations"."process_queue" WHERE "id" IN (SELECT "id" FROM "operations"."process_queue" WHERE "status" IN ('COMPLETED', 'CANCELED', 'SKIPPED') AND "updated_at" < ${days("RETENTION_FINISHED_JOB_DAYS")} LIMIT ${BATCH})`;
            case "failed_job":
                return Prisma.sql`DELETE FROM "operations"."process_queue" WHERE "id" IN (SELECT "id" FROM "operations"."process_queue" WHERE "status" IN ('FAILED', 'MISSING_INFORMATION') AND "updated_at" < ${days("RETENTION_FAILED_JOB_DAYS")} LIMIT ${BATCH})`;
            case "engine_call":
                return Prisma.sql`DELETE FROM "operations"."engine_call" WHERE "id" IN (SELECT "id" FROM "operations"."engine_call" WHERE "updated_at" < ${days("RETENTION_ENGINE_CALL_DAYS")} LIMIT ${BATCH})`;
            case "audit_entry":
                return Prisma.sql`DELETE FROM "operations"."audit_log" WHERE "id" IN (SELECT "id" FROM "operations"."audit_log" WHERE "created_at" < ${days("RETENTION_AUDIT_DAYS")} LIMIT ${BATCH})`;
            case "message":
                return Prisma.sql`DELETE FROM "resilientmq"."outbox_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."outbox_events" WHERE "namespace" = ${namespace} AND "status" IN ('PUBLISHED', 'ABANDONED') AND "createdAt" < ${days("RETENTION_MESSAGE_DAYS")} LIMIT ${BATCH})`;
            case "metric":
                return Prisma.sql`DELETE FROM "resilientmq"."metric_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."metric_events" WHERE "namespace" = ${namespace} AND "timestamp" < ${days("RETENTION_METRIC_DAYS")} LIMIT ${BATCH})`;
            case "received_message":
                return Prisma.sql`DELETE FROM "resilientmq"."inbox_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."inbox_events" WHERE "namespace" = ${namespace} AND "status" = 'DONE' AND "createdAt" < ${days("RETENTION_MESSAGE_DAYS")} LIMIT ${BATCH})`;
            case "result":
                return Prisma.sql`DELETE FROM "translation"."result" WHERE ("request_uuid", "language") IN (SELECT "request_uuid", "language" FROM "translation"."result" WHERE "expires_at" < now() LIMIT ${BATCH})`;
            case "request":
                return Prisma.sql`DELETE FROM "translation"."request" WHERE "uuid" IN (SELECT "uuid" FROM "translation"."request" WHERE "status" IN ('COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELED') AND "finished_at" < ${days("RETENTION_REQUEST_DAYS")} LIMIT ${BATCH})`;
        }
    }
}
