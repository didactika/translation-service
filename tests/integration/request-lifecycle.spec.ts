import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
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
});
