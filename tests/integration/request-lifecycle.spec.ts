import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { TranslateContentOrderSchema } from "../../src/modules/requests/request.schemas";
import { AssemblyRunner } from "../../src/modules/translation/assembly.runner";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/translations.types";

describe("the life of a request", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let writer: TestKey;

    const call = async (method: "GET" | "POST" | "DELETE", url: string, payload?: unknown): Promise<{ status: number; json: Json }> => {
        const response = await app.inject({ method, url, headers: { ...writer.header, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });

        return { status: response.statusCode, json: (response.body ? JSON.parse(response.body) : null) as Json };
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
        vi.useRealTimers();
    });

    it("refuses content it cannot store with 422 content_invalid, never 500, and stores nothing", async () => {
        const nul = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: [`Hola${String.fromCharCode(0)}`] } });
        const surrogate = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "document", format: "plain", text: "Hola \ud800" } });
        const reference = await call("POST", "/v1/translations", { request: { reference: `example-${String.fromCharCode(0)}` }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        expect([nul.status, nul.json.code, surrogate.status, surrogate.json.code, reference.status, reference.json.code]).toEqual([422, "content_invalid", 422, "content_invalid", 422, "content_invalid"]);
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("translates an HTML document whose entities name no character, with U+FFFD in their place", async () => {
        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "document", format: "html", text: "<p>Hola &#x110000; y &#0; adiós</p>" } });

        await drainQueue(app);

        expect(created.status).toBe(201);
        expect((await call("GET", `/v1/translations/${created.json.uuid}`)).json.status).toBe("completed");
        expect(engine.translations()[0]!.items).toEqual([{ text: "Hola � y � adiós" }]);
    });

    it("leaves a translation that has already completed as it is when it is canceled, results included", async () => {
        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app);

        const canceled = await call("DELETE", `/v1/translations/${created.json.uuid}`);

        expect([canceled.status, canceled.json.status]).toEqual([202, "completed"]);
        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`)).status).toBe(200);
        expect((await outboxEvents(app)).map((event) => event.name)).not.toContain("translation_canceled");
    });

    it("locks the request before its target, so that failing a target and canceling never wait for each other in a cycle", async () => {
        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);

        const other = new Client({ connectionString: process.env.DATABASE_URL });

        await other.connect();
        await other.query("BEGIN");
        await other.query(`SELECT 1 FROM "translation"."target" WHERE "request_uuid" = $1 FOR UPDATE`, [created.json.uuid]);

        const failing = app.get(RequestLedger).failTarget({ uuid: created.json.uuid as string, reference: null }, "en", { reason_code: "translation_broken", message: "Example.", retryable: false, attempts: 1 });

        await new Promise((resolve) => setTimeout(resolve, 500));

        const requestLock = await other.query(`SELECT 1 FROM "translation"."request" WHERE "uuid" = $1 FOR UPDATE SKIP LOCKED`, [created.json.uuid]);

        await other.query("COMMIT");
        await other.end();

        expect(await failing).toBe(true);
        expect(requestLock.rowCount).toBe(0);
    });

    it("fails a target at once, without saying it is assembling, when its result does not fit in events", async () => {
        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["x ".repeat(3000)] } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN, ProcessType.TRANSLATION_BLOCK]);

        const small = new ConfigService({ RESULT_RETENTION_HOURS: 1, EVENT_MAX_BYTES: 1500, EVENTS_ENABLED: true, EVENT_NAMESPACE: "translation" });
        const assembly = new AssemblyRunner(small, app.get(PrismaService), app.get(RequestLedger), new EventOutbox(small, app.get(MessageSigner)));
        const job = await app.get(PrismaService).processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSLATION_ASSEMBLY } });

        expect(await assembly.run(job)).toMatchObject({ result: "skipped", newDetails: { closedReason: "target_failed" } });
        expect((await call("GET", `/v1/translations/${created.json.uuid}`)).json).toMatchObject({ status: "failed", targets: [{ status: "failed", failure: { reason_code: "content_too_large", retryable: false } }] });
    });

    it("says what an open request waits for, and reads a list by cursor without counting it", async () => {
        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);
        engine.busy = 1;
        await drainQueue(app, [ProcessType.TRANSLATION_BLOCK]);

        const byCursor = await call("GET", "/v1/translations?cursor=&limit=10");

        expect((await call("GET", `/v1/translations/${created.json.uuid}`)).json).toMatchObject({ status: "translating", waiting_for: "engine_capacity" });
        expect(byCursor.json.pagination).toEqual({ page: 1, limit: 10, hasNext: false, hasPrev: false });
        expect((await app.get(PrismaService).block.findFirstOrThrow()).status).toBe("PENDING");
    });

    it("keeps an index on when each call to the engine last changed, for retention and metrics", async () => {
        const [row] = await app.get(PrismaService).$queryRaw<{ name: string | null }[]>`SELECT to_regclass('operations.engine_call_updated_at_idx')::text AS "name"`;

        expect(row?.name).toBe("operations.engine_call_updated_at_idx");
    });

    it("stamps every instant of a request by the clock of the database, whatever the clock of this host says", async () => {
        const prisma = app.get(PrismaService);
        const requests = app.get(RequestsService);
        const recent = (value: Date | string | null | undefined): boolean => value !== null && value !== undefined && new Date(value).getUTCFullYear() >= 2026;

        engine.missing.add("es>it");
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2001-01-01T00:00:00.000Z") });

        await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en", "it"], content: { type: "texts", items: ["Hola"] } });
        const canceled = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Adiós"] } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);
        await call("DELETE", `/v1/translations/${canceled.json.uuid}`);
        await drainQueue(app);
        await requests.cancelOrder({ uuid: "6a1f0c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "7b2e1d3f-4c5a-4b6c-9d8e-1f2a3b4c5d6e" } });
        await requests.submitOrder(TranslateContentOrderSchema.parse({ uuid: "8c3f2e4a-5d6b-4c7d-8e9f-2a3b4c5d6e7f", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "9d4a3f5b-6e7c-4d8e-9fa0-3b4c5d6e7f80" }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["x".repeat(20_001)] } }));
        vi.useRealTimers();

        const rows = await prisma.request.findMany({ include: { targets: true, blocks: true, results: true } });
        const history = rows.flatMap((row) => row.history as { at: string }[]);
        const ended = rows.filter((row) => row.status !== "QUEUED" && row.status !== "TRANSLATING");

        expect(rows).toHaveLength(4);
        expect(rows.every((row) => recent(row.createdAt))).toBe(true);
        expect(history.length).toBeGreaterThanOrEqual(rows.length);
        expect(history.every((step) => recent(step.at))).toBe(true);
        expect(ended.map((row) => recent(row.finishedAt))).toEqual(ended.map(() => true));
        expect(rows.filter((row) => row.startedAt !== null).every((row) => recent(row.startedAt))).toBe(true);
        expect(rows.flatMap((row) => row.targets).map((target) => [target.status, recent(target.finishedAt)]).sort()).toEqual([["CANCELED", true], ["DONE", true], ["FAILED", true]]);
        expect(rows.flatMap((row) => row.blocks).filter((block) => block.status === "DONE").map((block) => recent(block.doneAt))).toEqual([true]);
        expect(rows.flatMap((row) => row.results).map((result) => recent(result.expiresAt) && recent(result.createdAt))).toEqual([true]);
    });

    it("stamps fired_at of every event by the clock of the database, the same in the payload, its properties and its row", async () => {
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2001-01-01T00:00:00.000Z") });

        const created = await call("POST", "/v1/translations", { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app);
        await call("DELETE", `/v1/translations/${created.json.uuid}`);
        await app.get(RequestsService).cancelOrder({ uuid: "6a1f0c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "7b2e1d3f-4c5a-4b6c-9d8e-1f2a3b4c5d6e" } });
        vi.useRealTimers();

        const rows = await app.get(PrismaService).resilientMqOutboxEvent.findMany();

        expect(rows.map((row) => row.type?.split(".").pop()).sort()).toEqual(["translation_canceled", "translation_completed", "translation_request_completed", "translation_started"]);

        for (const row of rows) {
            const firedAt = (row.payloadJson as { fired_at: string }).fired_at;

            expect(new Date(firedAt).getUTCFullYear()).toBeGreaterThanOrEqual(2026);
            expect((row.propertiesJson as { timestamp: number }).timestamp).toBe(Date.parse(firedAt));
            expect(row.createdAt.toISOString()).toBe(firedAt);
        }
    });
});
