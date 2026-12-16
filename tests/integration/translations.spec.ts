import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import ContentParts from "../../src/modules/assembly/content-parts";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
import { AssemblyRunner } from "../../src/modules/translation/assembly.runner";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/translations.types";

describe("translations", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    const call = async (method: "GET" | "POST" | "DELETE", url: string, key: TestKey, payload?: unknown) => {
        const response = await app.inject({ method, url, headers: { ...key.header, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });
        const json = response.headers["content-type"]?.toString().includes("json") && response.body ? JSON.parse(response.body) as Json : null;

        return { status: response.statusCode, json: json as Json, text: response.body, type: String(response.headers["content-type"] ?? "") };
    };

    const ask = async (body: Json, key: TestKey = keys.writer!) => await call("POST", "/v1/translations", key, body);

    const segments = (count: number, language?: string) => Array.from({ length: count }, (_, index) => ({ start_ms: index * 2000, end_ms: index * 2000 + 1800, text: `Frase número ${index}.`, ...(language ? { language } : {}) }));

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([
            { id: "writer", scopes: ["translations:read", "translations:write"] },
            { id: "other", scopes: ["translations:read", "translations:write"] },
            { id: "auditor", scopes: ["translations:read", "translations:read_all", "operations:read"] },
        ]);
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

    it("translates timed segments into several languages, block by block, keeping their times", async () => {
        const created = await ask({ request: { reference: "course-2026/unit-01" }, source_language: "es", target_languages: ["en", "fr"], content: { type: "segments", items: segments(10) } });

        expect(created.status).toBe(201);
        expect(created.json).toMatchObject({ status: "queued", kind: "segments", units: 10, targets: [{ language: "en", status: "pending" }, { language: "fr", status: "pending" }] });

        await drainQueue(app);

        const read = await call("GET", `/v1/translations/${created.json.uuid}`, keys.writer!);

        expect(read.json).toMatchObject({ status: "completed", targets: [{ language: "en", status: "done", blocks: { total: 3, done: 3 } }, { language: "fr", status: "done" }] });
        expect(read.json.history.map((step: Json) => step.status)).toEqual(["queued", "planning", "translating", "completed"]);

        const result = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!);
        const items = result.json.target.content.items as Json[];

        expect(items).toHaveLength(10);
        expect(items[3]).toEqual({ start_ms: 6000, end_ms: 7800, text: "en: Frase número 3." });
        expect(result.json.target).toMatchObject({ language: "en", routes: [{ source: "es", model: "opus-mt-es-en" }], copied: 0, untranslated: 0, item_count: 10 });

        const events = await outboxEvents(app);
        const names = events.map((event) => event.name);

        expect(names.filter((name) => name === "translation_started")).toHaveLength(1);
        expect(names.filter((name) => name === "translation_completed")).toHaveLength(2);
        expect(names.at(-1)).toBe("translation_request_completed");
        expect(events.at(-1)!.payload).toMatchObject({ request: { uuid: created.json.uuid, reference: "course-2026/unit-01" }, status: "completed", targets: [{ language: "en", status: "done" }, { language: "fr", status: "done" }] });

        const completed = events.find((event) => event.name === "translation_completed" && (event.payload as Json).target.language === "en")!.payload as Json;

        expect(completed.target.content.items).toEqual(items);
        expect(completed.target.sha256).toBe(ContentParts.fingerprint({ type: "segments", items: items as never }).sha256);
        expect(await app.get(PrismaService).block.findMany({ select: { status: true, items: true, translations: true } })).toEqual(Array.from({ length: 6 }, () => ({ status: "DONE", items: null, translations: null })));
        expect((await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid: created.json.uuid } })).content).toBeNull();
    });

    it("gives segments as WebVTT, SubRip and text", async () => {
        const created = await ask({ source_language: "es", target_languages: ["en"], content: { type: "segments", items: segments(2) } });

        await drainQueue(app);

        const vtt = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result?format=vtt`, keys.writer!);
        const srt = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result?format=srt`, keys.writer!);

        expect(vtt.type).toContain("text/vtt");
        expect(vtt.text).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:01.800\nen: Frase número 0.\n\n00:00:02.000 --> 00:00:03.800\nen: Frase número 1.\n");
        expect(srt.text.startsWith("1\n00:00:00,000 --> 00:00:01,800\nen: Frase número 0.\n")).toBe(true);
    });

    it("translates each segment from its own language, copies what is already in the target, and leaves out a language without route", async () => {
        engine.missing.add("eu>en");

        const created = await ask({
            source_language: "es",
            target_languages: ["en"],
            content: { type: "segments", items: [{ start_ms: 0, end_ms: 900, text: "Hola a todos." }, { start_ms: 1000, end_ms: 1900, text: "Bonjour.", language: "fr" }, { start_ms: 2000, end_ms: 2900, text: "Already English.", language: "en" }, { start_ms: 3000, end_ms: 3900, text: "Kaixo.", language: "eu" }] },
        });

        await drainQueue(app);

        const result = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!);

        expect(result.json.target.content.items.map((item: Json) => [item.text, item.language])).toEqual([["en: Hola a todos.", undefined], ["en: Bonjour.", undefined], ["Already English.", undefined], ["Kaixo.", "eu"]]);
        expect(result.json.target).toMatchObject({ copied: 1, untranslated: 1, routes: [{ source: "es" }, { source: "fr" }] });
        expect(engine.translations().map((body) => body.source).sort()).toEqual(["es", "fr"]);
    });

    it("fails a target language without route from the main language and completes the others", async () => {
        engine.missing.add("es>it");

        const created = await ask({ request: { reference: "example-100001" }, source_language: "es", target_languages: ["en", "it"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app);

        const read = await call("GET", `/v1/translations/${created.json.uuid}`, keys.writer!);
        const events = await outboxEvents(app);

        expect(read.json).toMatchObject({ status: "partially_completed", failure: null, targets: [{ language: "en", status: "done" }, { language: "it", status: "failed", failure: { reason_code: "pair_unsupported" } }] });
        expect(events.find((event) => event.name === "translation_failed")!.payload).toMatchObject({ request: { reference: "example-100001" }, target_language: "it", failure: { reason_code: "pair_unsupported", retryable: false } });
        expect(events.at(-1)!.payload).toMatchObject({ status: "partially_completed", partial: true, targets: [{ language: "en", status: "done" }, { language: "it", status: "failed", reason_code: "pair_unsupported" }] });
        expect((await call("GET", "/v1/translations?status=partially_completed", keys.writer!)).json.data.map((one: Json) => one.uuid)).toEqual([created.json.uuid]);
    });

    it("fails the request when no target language can be translated", async () => {
        engine.missing.add("es>it");

        const created = await ask({ source_language: "es", target_languages: ["it"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app);

        expect((await call("GET", `/v1/translations/${created.json.uuid}`, keys.writer!)).json).toMatchObject({ status: "failed", failure: { reason_code: "pair_unsupported", retryable: false, message: "No target language could be translated: it (pair_unsupported)." } });
        expect((await outboxEvents(app)).at(-1)!.payload).toMatchObject({ status: "failed", partial: false, failure: { reason_code: "pair_unsupported" } });
        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/it/result`, keys.writer!)).json).toMatchObject({ status: 410, code: "result_failed" });
    });

    it("translates a Markdown document and keeps its format", async () => {
        const text = "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes.\n\n```sh\nnpm test\n```\n";
        const created = await ask({ source_language: "es", target_languages: ["en"], content: { type: "document", format: "markdown", text } });

        await drainQueue(app);

        const raw = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result?format=text`, keys.writer!);
        const json = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!);

        expect(raw.type).toContain("text/markdown");
        expect(raw.text).toBe("# en: Bienvenida\n\nen: Lee [en: la guía](https://docs.example.org/guia) en: antes.\n\n```sh\nnpm test\n```\n");
        expect(json.json.target).toMatchObject({ item_count: 1, content: { type: "document", format: "markdown" } });
        expect(json.json.target.sha256).toBe(ContentParts.fingerprint({ type: "document", format: "markdown", text: raw.text }).sha256);
    });

    it("translates loose texts at once, without storing anything", async () => {
        const answer = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["Hola", "Adiós"] });
        const same = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "es", texts: ["Hola"] });
        const big = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["x".repeat(10_001)] });

        engine.busy = 1;

        const busy = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["Hola"] });

        engine.missing.add("es>it");

        const unsupported = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "it", texts: ["Hola"] });

        expect(answer.json).toEqual({ source_language: "es", target_language: "en", texts: ["en: Hola", "en: Adiós"], route: { model: "opus-mt-es-en", score: 0.9 }, errors: [] });
        expect(same.json.texts).toEqual(["Hola"]);
        expect([big.status, big.json.code]).toEqual([422, "content_too_large"]);
        expect([busy.status, busy.json.code]).toEqual([503, "engine_busy"]);
        expect([unsupported.status, unsupported.json.code]).toEqual([422, "pair_unsupported"]);
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("answers a text translated broken as the model wrote it, named in errors, even when every text is broken", async () => {
        const some = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["Hola", "texto BROKEN aquí"] });
        const all = await call("POST", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["BROKEN uno", "BROKEN dos"] });

        expect(some.status).toBe(200);
        expect(some.json.texts).toEqual(["en: Hola", "again again again again"]);
        expect(some.json.errors).toEqual([{ index: 1, code: "translation_broken" }]);
        expect(all.status).toBe(200);
        expect(all.json.errors).toEqual([{ index: 0, code: "translation_broken" }, { index: 1, code: "translation_broken" }]);
        expect(engine.calls.at(-1)?.body).toMatchObject({ keep_broken: true });
    });

    it("waits without spending an attempt while the engine is full, and tries again when it fails", async () => {
        const created = await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);
        engine.busy = 1;

        const first = await drainQueue(app, [ProcessType.TRANSLATION_BLOCK]);

        engine.broken = 1;

        const second = await drainQueue(app, [ProcessType.TRANSLATION_BLOCK]);

        await drainQueue(app);

        expect(first[0]).toMatchObject({ result: "notYet", retryAfterMs: 1000 });
        expect(second[0]).toMatchObject({ result: "retry", newDetails: { failureCode: "engine_unavailable" } });
        expect((await call("GET", `/v1/translations/${created.json.uuid}`, keys.writer!)).json.status).toBe("completed");
    });

    it("fails a target none of whose texts can be translated, without holding back the others", async () => {
        engine.missing.add("es>fr");

        const created = await ask({ source_language: "es", target_languages: ["en", "pt"], content: { type: "texts", items: ["BROKEN hola", "BROKEN text"] } });

        await drainQueue(app);

        const read = await call("GET", `/v1/translations/${created.json.uuid}`, keys.writer!);

        expect(read.json.targets.map((target: Json) => [target.language, target.status, target.failure?.reason_code])).toEqual([["en", "failed", "translation_broken"], ["pt", "failed", "translation_broken"]]);
        expect(read.json.status).toBe("failed");
    });

    it("cancels a request, erases what is left of it and skips the blocks that had not started", async () => {
        const created = await ask({ request: { reference: "example-100003" }, source_language: "es", target_languages: ["en"], content: { type: "segments", items: segments(12) } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);

        const canceled = await call("DELETE", `/v1/translations/${created.json.uuid}`, keys.writer!);
        const outcomes = await drainQueue(app);
        const prisma = app.get(PrismaService);

        expect(canceled.status).toBe(202);
        expect(canceled.json).toMatchObject({ status: "canceled", targets: [{ language: "en", status: "canceled" }] });
        expect(outcomes).toEqual([]);
        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["translation_canceled"]);
        expect(await prisma.block.findMany({ select: { status: true, items: true } })).toEqual([{ status: "CANCELED", items: null }, { status: "CANCELED", items: null }, { status: "CANCELED", items: null }]);
        expect(await prisma.processQueue.findMany({ where: { type: ProcessType.TRANSLATION_BLOCK }, select: { status: true, dedupeKey: true, details: true } })).toEqual(Array.from({ length: 3 }, () => expect.objectContaining({ status: "CANCELED", dedupeKey: null, details: expect.objectContaining({ lastReason: "the request was canceled" }) })));
        expect((await call("DELETE", `/v1/translations/${created.json.uuid}`, keys.writer!)).json.status).toBe("canceled");
        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!)).json).toMatchObject({ status: 410, code: "result_canceled" });
    });

    it("creates no new work for a repeated request.uuid, and refuses one used by another requester", async () => {
        const body = { request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } };
        const first = await ask(body);
        const again = await ask(body);
        const stranger = await ask(body, keys.other);

        expect([first.status, again.status, stranger.status]).toEqual([201, 200, 409]);
        expect(await app.get(PrismaService).processQueue.count({ where: { type: ProcessType.TRANSLATION_PLAN } })).toBe(1);
    });

    it("refuses content over its limits and bodies that do not follow the schema", async () => {
        const many = await ask({ source_language: "es", target_languages: Array.from({ length: 21 }, (_, index) => `x${String.fromCharCode(97 + index)}`), content: { type: "texts", items: ["Hola"] } });
        const long = await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["x".repeat(20_001)] } });
        const wrong = await ask({ source_language: "es", target_languages: ["en"], content: { type: "spreadsheet" } });

        expect([many.status, many.json.code]).toEqual([422, "content_too_large"]);
        expect([long.status, long.json.code]).toEqual([422, "content_too_large"]);
        expect(wrong.status).toBe(400);
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("lists by status and by reference, page by page, and shows each requester only its own", async () => {
        for (let index = 0; index < 3; index++) await ask({ request: { reference: `example-10000${index % 2}` }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } }, keys.other);

        const firstPage = await call("GET", "/v1/translations?limit=2", keys.writer!);
        const secondPage = await call("GET", "/v1/translations?limit=2&page=2", keys.writer!);
        const firstByCursor = await call("GET", "/v1/translations?limit=2&cursor=", keys.writer!);
        const secondByCursor = await call("GET", `/v1/translations?limit=2&cursor=${firstByCursor.json.pagination.nextCursor}`, keys.writer!);
        const both = await call("GET", "/v1/translations?page=1&cursor=", keys.writer!);
        const byReference = await call("GET", "/v1/translations?reference=example-100001", keys.writer!);
        const queued = await call("GET", "/v1/translations?status=queued", keys.auditor!);
        const strangers = await call("GET", `/v1/translations/${firstPage.json.data[0].uuid}`, keys.other!);

        expect(firstPage.json).toMatchObject({ data: [expect.anything(), expect.anything()], pagination: { page: 1, limit: 2, total: 3, totalPages: 2, hasNext: true, hasPrev: false } });
        expect(firstPage.json._links.next.href).toMatch(/\/v1\/translations\?page=2&limit=2$/);
        expect(secondPage.json).toMatchObject({ data: [expect.anything()], pagination: { page: 2, hasNext: false, hasPrev: true } });
        expect(firstByCursor.json.data.map((one: { uuid: string }) => one.uuid)).toEqual(firstPage.json.data.map((one: { uuid: string }) => one.uuid));
        expect(secondByCursor.json).toMatchObject({ data: [{ uuid: secondPage.json.data[0].uuid }], pagination: { hasNext: false } });
        expect(secondByCursor.json._links).not.toHaveProperty("next");
        expect(both.status).toBe(400);
        expect(byReference.json.data).toHaveLength(1);
        expect(queued.json.data).toHaveLength(4);
        expect(strangers.status).toBe(404);
    });

    it("answers 409 for a result not ready yet, 404 for a language not asked for and 410 for one past its retention", async () => {
        const created = await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!)).status).toBe(409);
        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/de/result`, keys.writer!)).status).toBe(404);

        await drainQueue(app);
        await app.get(PrismaService).result.deleteMany();

        expect((await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!)).status).toBe(410);
    });

    it("cuts a result too large for one event into ordered parts that join back into the whole", async () => {
        const created = await ask({ source_language: "es", target_languages: ["en"], content: { type: "segments", items: segments(40) } });

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN, ProcessType.TRANSLATION_BLOCK]);

        const small = new ConfigService({ RESULT_RETENTION_HOURS: 1, EVENT_MAX_BYTES: 1500, EVENTS_ENABLED: true, EVENT_NAMESPACE: "translation" });
        const assembly = new AssemblyRunner(small, app.get(PrismaService), app.get(RequestLedger), new EventOutbox(small, app.get(MessageSigner)));
        const job = await app.get(PrismaService).processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSLATION_ASSEMBLY } });

        expect((await assembly.run(job)).result).toBe("succeeded");

        const parts = (await outboxEvents(app)).filter((event) => event.name === "translation_completed").map((event) => event.payload as Json);
        const joined = parts.flatMap((part) => part.target.content.items);
        const result = await call("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, keys.writer!);

        expect(parts.length).toBeGreaterThan(2);
        expect(parts.map((part) => part.target.part)).toEqual(parts.map((_, index) => ({ index, count: parts.length })));
        expect(parts.every((part) => Buffer.byteLength(JSON.stringify(part)) <= 1500)).toBe(true);
        expect(joined).toEqual(result.json.target.content.items);
        expect(new Set(parts.map((part) => part.target.sha256))).toEqual(new Set([ContentParts.fingerprint({ type: "segments", items: joined }).sha256]));
    });

    it("tells its routes, its languages and the capacity of the engine, and runs twice as many blocks as slots", async () => {
        const routes = await call("GET", "/v1/routes", keys.writer!);
        const languages = await call("GET", "/v1/languages", keys.writer!);
        const capacity = await call("GET", "/v1/operations/engine", keys.auditor!);

        expect(routes.json.items).toHaveLength(20);
        expect(routes.json.items[0]).toEqual({ source: "en", target: "es", model: "opus-mt-en-es", score: 0.9 });
        expect(languages.json.items[1]).toEqual({ language: "es", targets: ["en", "fr", "it", "pt"] });
        expect(capacity.json).toMatchObject({ slots: 2 });

        await app.get(EngineClient).capacity();

        expect((app.get(ServiceWorker) as unknown as { concurrency: Record<string, number> }).concurrency[ProcessType.TRANSLATION_BLOCK]).toBe(4);
        expect((await call("GET", "/v1/operations/engine", keys.writer!)).status).toBe(403);
    });
});
