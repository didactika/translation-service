import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType, type ProcessQueue } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import ContentUnitsBuilder from "../../src/modules/content/content-units";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
import { BlockRunner } from "../../src/modules/translation/block.runner";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/translations.types";

/** The settings of the engine client and the block runner that a test may change. */
const SETTINGS = ["ENGINE_URL", "ENGINE_TOKEN", "ENGINE_TIMEOUT_MS", "ENGINE_BUSY_RETRY_MS", "ENGINE_CAPACITY_REFRESH_MS", "ENGINE_UNAVAILABLE_GRACE_MS", "ENGINE_WORKER_REPLICAS", "ENGINE_URGENT_WAIT_MS", "ENGINE_NOT_RESIDENT_LIMIT", "BLOCK_BROKEN_RETRIES"];

describe("the answers of the engine", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let writer: TestKey;

    const ask = async (body: Json): Promise<string> => {
        const response = await app.inject({ method: "POST", url: "/v1/translations", headers: { ...writer.header, "content-type": "application/json" }, payload: JSON.stringify(body) });

        return (JSON.parse(response.body) as { uuid: string }).uuid;
    };

    const read = async (uuid: string): Promise<Json> => JSON.parse((await app.inject({ method: "GET", url: `/v1/translations/${uuid}`, headers: writer.header })).body) as Json;

    const runnerWith = (overrides: Record<string, unknown>): BlockRunner => {
        const base = app.get(ConfigService);
        const config = new ConfigService({ ...Object.fromEntries(SETTINGS.map((name) => [name, base.get(name)])), ...overrides });

        return new BlockRunner(config, app.get(PrismaService), new EngineClient(config, app.get(PrismaService)), app.get(RequestLedger), app.get(EventOutbox), app.get(ProcessQueueService));
    };

    const clientWith = (overrides: Record<string, unknown>): EngineClient => {
        const base = app.get(ConfigService);

        return new EngineClient(new ConfigService({ ...Object.fromEntries(SETTINGS.map((name) => [name, base.get(name)])), ...overrides }), app.get(PrismaService));
    };

    const blockJob = async (): Promise<ProcessQueue> => await app.get(PrismaService).processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSLATION_BLOCK } });

    const planned = async (texts: string[] = ["Hola", "AdiÃ³s"]): Promise<string> => {
        const uuid = await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: texts } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);

        return uuid;
    };

    beforeAll(async () => {
        await engine.start();
        writer = (await writeKeys([{ id: "writer", scopes: ["translations:read", "translations:write"] }])).writer!;
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps no short answer, nor broken items the engine does not name: asks again up to BLOCK_BROKEN_RETRIES times, then fails the target with translation_broken", async () => {
        const uuid = await planned();

        engine.short = 1;
        engine.unnamedBroken = 2;

        const outcomes = [...await drainQueue(app), ...await drainQueue(app), ...await drainQueue(app)];
        const request = await read(uuid);

        expect(outcomes.filter((one) => one.type === ProcessType.TRANSLATION_BLOCK).map((one) => one.result)).toEqual(["retry", "retry", "skipped"]);
        expect(request).toMatchObject({ status: "failed", targets: [{ language: "en", status: "failed", failure: { reason_code: "translation_broken", retryable: false } }] });
        expect(await app.get(PrismaService).result.count()).toBe(0);
        expect((await outboxEvents(app)).map((event) => event.name)).not.toContain("translation_completed");
    });

    it("keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language", async () => {
        const uuid = await planned(["Hola", "AdiÃ³s", "bla bla bla"]);

        engine.brokenItems = 1;

        const outcomes = await drainQueue(app);
        const request = await read(uuid);
        const completed = (await outboxEvents(app)).filter((event) => event.name === "translation_completed");
        const result = JSON.parse((await app.inject({ method: "GET", url: `/v1/translations/${uuid}/targets/en/result`, headers: writer.header })).body) as Json;

        expect(outcomes.filter((one) => one.type === ProcessType.TRANSLATION_BLOCK).map((one) => one.result)).toEqual(["succeeded"]);
        expect(request).toMatchObject({ status: "completed", targets: [{ language: "en", status: "done", failure: null, review: [{ index: 2, reason: "broken" }] }] });
        expect(completed.map((event) => (event.payload as Json).target.review)).toEqual([[{ index: 2, reason: "broken" }]]);
        expect(result.target.review).toEqual([{ index: 2, reason: "broken" }]);
        expect(result.target.content.items[2].text).toBe("");
    });

    it("lists nothing for review when every item is translated", async () => {
        const uuid = await planned();

        await drainQueue(app);

        expect(await read(uuid)).toMatchObject({ status: "completed", targets: [{ status: "done", review: [] }] });
        expect((await outboxEvents(app)).filter((event) => event.name === "translation_completed").map((event) => (event.payload as Json).target.review)).toEqual([[]]);
    });

    it("fails the target at once when the engine refuses a call it says cannot work again, whatever the code", async () => {
        const uuid = await planned();

        engine.refusals = 1;
        await drainQueue(app);

        expect(await read(uuid)).toMatchObject({ status: "failed", targets: [{ status: "failed", failure: { reason_code: "invalid_request", retryable: false, attempts: 1 } }] });
        expect(engine.translations()).toHaveLength(1);
    });

    it("waits for a model the engine is loading, and fails the target with model_not_resident once it says so too often", async () => {
        const uuid = await planned();
        const runner = runnerWith({ ENGINE_NOT_RESIDENT_LIMIT: 2 });
        const job = await blockJob();

        engine.notResident = 5;

        const first = await runner.run(job);
        const second = await runner.run({ ...job, details: first.newDetails as object });

        expect(first).toMatchObject({ result: "notYet", reason: "model_not_resident", newDetails: { notResidentAnswers: 1 } });
        expect(second).toMatchObject({ result: "skipped", newDetails: { closedReason: "target_failed" } });
        expect(await read(uuid)).toMatchObject({ targets: [{ failure: { reason_code: "model_not_resident", retryable: false } }] });
    });

    it("waits for an engine that hangs, without spending an attempt, and the request says what it waits for", async () => {
        const uuid = await planned();
        const runner = runnerWith({ ENGINE_TIMEOUT_MS: 1000 });
        const job = await blockJob();

        engine.hangs = 1;
        engine.hangMs = 3000;

        const waited = await runner.run(job);
        const waiting = await read(uuid);
        const block = await app.get(PrismaService).block.findFirstOrThrow();

        expect(waited).toMatchObject({ result: "notYet", retryAfterMs: 5000, newDetails: { waitReason: "engine_unavailable" } });
        expect(waiting).toMatchObject({ status: "translating", waiting_for: "engine_unavailable" });
        expect(block.status).toBe("PENDING");
        expect(await app.get(PrismaService).engineCall.findFirstOrThrow()).toMatchObject({ status: "retrying", attempts: 1 });

        expect(await runner.run({ ...job, details: waited.newDetails as object })).toMatchObject({ result: "succeeded" });
        expect((await read(uuid)).waiting_for).toBe("none");
    });

    it("ends a call that never goes idle at ENGINE_TIMEOUT_MS from its start", async () => {
        await planned();

        const runner = runnerWith({ ENGINE_TIMEOUT_MS: 1000 });

        engine.trickles = 1;

        const started = Date.now();
        const outcome = await runner.run(await blockJob());

        expect(outcome).toMatchObject({ result: "notYet", reason: "engine_unavailable" });
        expect(Date.now() - started).toBeLessThan(3000);
    });

    it("never spends an attempt on an engine that does not answer, even past the grace, which counts from the job's own first call", async () => {
        await planned();

        const runner = runnerWith({ ENGINE_URL: "http://127.0.0.1:1", ENGINE_UNAVAILABLE_GRACE_MS: 0 });
        const outcome = await runner.run(await blockJob());

        expect(outcome).toMatchObject({ result: "notYet", retryAfterMs: 30_000, newDetails: { outageSince: expect.any(Number) } });
    });

    it("writes the call as started before it is sent, and a call that ends after its request closed stays failed", async () => {
        const uuid = await planned();
        const runner = runnerWith({ ENGINE_TIMEOUT_MS: 10_000 });

        engine.hangs = 1;
        engine.hangMs = 1500;

        const running = runner.run(await blockJob());

        await new Promise((resolve) => setTimeout(resolve, 500));

        expect(await app.get(PrismaService).engineCall.findFirstOrThrow()).toMatchObject({ status: "started", attempts: 1 });

        await app.inject({ method: "DELETE", url: `/v1/translations/${uuid}`, headers: writer.header });
        await running;

        expect(await app.get(PrismaService).engineCall.findFirstOrThrow()).toMatchObject({ status: "failed" });
        expect(await app.get(PrismaService).block.findFirstOrThrow()).toMatchObject({ status: "CANCELED" });
    });

    it("translates a block from its own row, without reading the content of its request", async () => {
        const uuid = await planned();
        const parse = vi.spyOn(ContentUnitsBuilder, "of");

        await drainQueue(app, [ProcessType.TRANSLATION_BLOCK]);

        expect(parse).not.toHaveBeenCalled();

        await drainQueue(app);

        const result = JSON.parse((await app.inject({ method: "GET", url: `/v1/translations/${uuid}/targets/en/result`, headers: writer.header })).body) as Json;

        expect(result.target.content.items).toEqual([{ text: "en: Hola" }, { text: "en: AdiÃ³s" }]);
    });

    it("with 2 slots and 1 worker replica, sends the engine 2 calls at once and runs 4 blocks", async () => {
        const client = clientWith({ ENGINE_WORKER_REPLICAS: 1 });

        await client.capacity();

        engine.hangs = 4;
        engine.hangMs = 400;

        await Promise.all([0, 1, 2, 3].map(async (index) => await client.translate("es", "en", "texts", [{ text: "Hola" }], `translate:0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e:en:${index}`)));
        await app.get(EngineClient).capacity();

        expect(client.slots).toBe(2);
        expect(engine.maxInFlight).toBe(2);
        expect((app.get(ServiceWorker) as unknown as { concurrency: Record<string, number> }).concurrency[ProcessType.TRANSLATION_BLOCK]).toBe(4);
    });

    it("divides the slots among the worker replicas, and never in the API, whose calls are urgent", async () => {
        const workers = clientWith({ ENGINE_WORKER_REPLICAS: 2 });
        const runtime = process.env.RUNTIME_NAME;

        process.env.RUNTIME_NAME = "api";

        const api = clientWith({ ENGINE_WORKER_REPLICAS: 2 });

        if (runtime === undefined) delete process.env.RUNTIME_NAME;
        else process.env.RUNTIME_NAME = runtime;

        await workers.capacity();
        await api.capacity();

        expect([workers.slots, api.slots]).toEqual([1, 2]);
    });
});
