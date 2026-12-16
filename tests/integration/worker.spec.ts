import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase } from "../support/test-application";

const REQUEST_UUID = "84655405-73b4-40cc-8774-c8105ffd94ce";

const request = (uuid: string, status: "TRANSLATING" | "COMPLETED", finishedAt?: Date) => ({
    uuid, reference: "example-100001", source: "api" as const, owner: "writer", sourceLanguage: "es", kind: "texts" as const, content: { type: "texts", items: [{ text: "Hola" }] }, status, history: [], ...(finishedAt ? { finishedAt } : {}),
});

describe("the background work", () => {
    let app: NestFastifyApplication;

    beforeAll(async () => {
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await resetDatabase(app);
    });

    it("removes what passed its retention, in every target", async () => {
        const prisma = app.get(PrismaService);
        const old = new Date(Date.now() - 400 * 86_400_000);
        const kept = "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e";

        await prisma.$transaction([
            prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
            prisma.processQueue.create({ data: { type: ProcessType.TRANSLATION_PLAN, status: ProcessStatus.COMPLETED, details: { requestUuid: kept }, updatedAt: old } }),
            prisma.engineCall.create({ data: { operation: "translate", status: "completed", createdAt: old, updatedAt: old } }),
            prisma.engineCall.create({ data: { operation: "translate", status: "retrying", createdAt: old } }),
            prisma.auditLog.create({ data: { subject: "key:admin", action: "request_translation", target: "translation", result: "ok", createdAt: old } }),
            prisma.request.create({ data: request(REQUEST_UUID, "COMPLETED", old) }),
            prisma.request.create({ data: request(kept, "COMPLETED", new Date()) }),
            prisma.result.create({ data: { requestUuid: kept, language: "en", content: {}, itemCount: 0, sha256: "0".repeat(64), bytes: 2, routes: [], computeMs: 0, expiresAt: old } }),
            prisma.processQueue.createMany({ data: ["finished_job", "engine_call", "audit_entry", "result", "request"].map((target) => ({ type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PENDING, details: { target } })) }),
        ]);

        await drainQueue(app, [ProcessType.RETENTION_CLEANUP]);

        expect(await prisma.engineCall.findMany({ select: { status: true } })).toEqual([{ status: "retrying" }]);
        expect(await prisma.auditLog.count({ where: { createdAt: old } })).toBe(0);
        expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSLATION_PLAN } })).toBe(0);
        expect(await prisma.result.count()).toBe(0);
        expect(await prisma.request.findMany({ select: { uuid: true } })).toEqual([{ uuid: kept }]);
    });

    it("does not queue the same work twice while it is unfinished", async () => {
        const service = app.get(ProcessQueueService);

        await service.enqueue(ProcessType.TRANSLATION_BLOCK, { requestUuid: REQUEST_UUID, language: "en", index: 3 });
        await service.enqueue(ProcessType.TRANSLATION_BLOCK, { requestUuid: REQUEST_UUID, language: "en", index: 3 });
        await service.enqueue(ProcessType.TRANSLATION_BLOCK, { requestUuid: REQUEST_UUID, language: "fr", index: 3 });

        expect(await app.get(PrismaService).processQueue.count({ where: { type: ProcessType.TRANSLATION_BLOCK } })).toBe(2);
    });

    it("fails the target language, closes the request and raises the alert when a block runs out of attempts", async () => {
        const prisma = app.get(PrismaService);

        await prisma.request.create({ data: { ...request(REQUEST_UUID, "TRANSLATING"), targets: { createMany: { data: [{ language: "en", status: "TRANSLATING", blocksTotal: 1 }] } } } });

        const job = await prisma.processQueue.create({ data: { type: ProcessType.TRANSLATION_BLOCK, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { requestUuid: REQUEST_UUID, language: "en", index: 0, failureCode: "engine_unavailable" } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details, lastError: "EngineError: The engine failed" });

        const events = await outboxEvents(app);

        expect(events.map((event) => event.name)).toEqual(["translation_failed", "translation_request_completed", "notification_generated"]);
        expect(events[0]!.payload).toMatchObject({ target_language: "en", failure: { reason_code: "engine_unavailable", attempts: 6 } });
        expect(events[1]!.payload).toMatchObject({ status: "failed", targets: [{ language: "en", status: "failed", reason_code: "engine_unavailable" }] });
        expect(events[2]!.payload).toMatchObject({ notification: { kind: "translation_job_failed", details: { job_type: "TRANSLATION_BLOCK", request_uuid: REQUEST_UUID, target_language: "en", block: 0 } } });
        expect((await prisma.request.findUniqueOrThrow({ where: { uuid: REQUEST_UUID } })).status).toBe("FAILED");
    });

    it("fails the target language with engine_unavailable when a block waited for the engine longer than the worker allows", async () => {
        const prisma = app.get(PrismaService);

        await prisma.request.create({ data: { ...request(REQUEST_UUID, "TRANSLATING"), targets: { createMany: { data: [{ language: "en", status: "TRANSLATING", blocksTotal: 1 }] } } } });

        const job = await prisma.processQueue.create({ data: { type: ProcessType.TRANSLATION_BLOCK, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { requestUuid: REQUEST_UUID, language: "en", index: 0, waitReason: "engine_unavailable" } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 0, details: job.details, lastError: "WaitTimeout: gave up after waiting for 361 minutes: engine_unavailable" });

        expect((await prisma.target.findFirstOrThrow()).failure).toMatchObject({ reason_code: "engine_unavailable", retryable: true });
        expect((await prisma.request.findUniqueOrThrow({ where: { uuid: REQUEST_UUID } })).status).toBe("FAILED");
    });

    it("fails the whole request when its plan runs out of attempts", async () => {
        const prisma = app.get(PrismaService);

        await prisma.request.create({ data: { ...request(REQUEST_UUID, "TRANSLATING"), status: "PLANNING", targets: { createMany: { data: [{ language: "en" }] } } } });

        const job = await prisma.processQueue.create({ data: { type: ProcessType.TRANSLATION_PLAN, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { requestUuid: REQUEST_UUID } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details });

        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["translation_failed", "notification_generated"]);
        expect((await prisma.target.findFirstOrThrow()).status).toBe("FAILED");
    });

    it("gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling", () => {
        const worker = app.get(ServiceWorker) as unknown as { maxAttempts: number; buildProcessUpdate(process: unknown, outcome: unknown): { status: ProcessStatus; attempts: number } };
        const job = (attempts: number) => ({ id: 1, type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PROCESSING, attempts, details: {} });
        const retry = { id: 1, result: "retry", error: new Error("The service it calls failed") };

        expect(worker.buildProcessUpdate(job(0), retry)).toMatchObject({ status: ProcessStatus.RETRYING, attempts: 1 });
        expect(worker.buildProcessUpdate(job(worker.maxAttempts - 1), retry)).toMatchObject({ status: ProcessStatus.FAILED, attempts: worker.maxAttempts });
    });

    it("keeps no table for marks of deleted records, which it never wrote", async () => {
        const [row] = await app.get(PrismaService).$queryRaw<{ table: string | null }[]>`SELECT to_regclass('operations.deleted_record')::text AS "table"`;

        expect(row?.table).toBeNull();
    });
});
