import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { TranslateContentOrderSchema } from "../../src/modules/requests/request.schemas";
import { RequestsService } from "../../src/modules/requests/requests.service";
import CursorUtils from "../../src/shared/utils/cursor.utils";
import { OpenApiContract } from "../support/contract";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/translations.types";

describe("the edges of the HTTP API", () => {
    const engine = new FakeEngine();
    const contract = new OpenApiContract();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    const send = async (method: "GET" | "POST" | "DELETE", url: string, route: string, key: TestKey | null, body?: unknown, contentType = "application/json") => {
        const payload = body === undefined ? undefined : typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
        const response = await app.inject({ method, url, headers: { ...(key ? key.header : {}), ...(payload === undefined ? {} : { "content-type": contentType }) }, ...(payload === undefined ? {} : { payload }) });
        const type = String(response.headers["content-type"] ?? "");
        const json = type.includes("json") && response.body ? JSON.parse(response.body) as Json : null;
        const problems = contract.check({ method, route, status: response.statusCode, contentType: type, body: json ?? response.body });

        return { status: response.statusCode, json: json as Json, text: response.body, type, problems };
    };
    const ask = async (body: unknown, key: TestKey = keys.writer!) => await send("POST", "/v1/translations", "/v1/translations", key, body);
    const good = { source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } };
    const one = "/v1/translations/{uuid}";
    const result = "/v1/translations/{uuid}/targets/{language}/result";

    const keySpecs = (soonMs: number) => [
        { id: "writer", scopes: ["translations:read", "translations:write"] },
        { id: "other", scopes: ["translations:read", "translations:write"] },
        { id: "everyone", scopes: ["translations:read", "translations:write", "translations:read_all"] },
        { id: "reader", scopes: ["translations:read"] },
        { id: "expired", expiresAt: "2020-01-01T00:00:00Z" },
        { id: "soon", scopes: ["translations:read"], expiresAt: new Date(Date.now() + soonMs).toISOString() },
    ];

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys(keySpecs(3_600_000));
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

    it("refuses with 400 every body that does not follow the schema, and stores nothing", async () => {
        const bodies: unknown[] = [
            [],
            null,
            "\"just a string\"",
            { ...good, extra: 1 },
            { ...good, request: { uuid: "not-a-uuid" } },
            { ...good, request: { reference: "x".repeat(201) } },
            { ...good, request: { reference: null } },
            { ...good, request: { priority: "urgent" } },
            { ...good, request: { extra: 1 } },
            { ...good, source_language: "english" },
            { ...good, source_language: 1 },
            { ...good, source_language: "" },
            { ...good, target_languages: [] },
            { ...good, target_languages: "en" },
            { ...good, target_languages: ["e"] },
            { ...good, content: { type: "texts", items: [] } },
            { ...good, content: { type: "texts", items: [1] } },
            { ...good, content: { type: "texts", items: [{ text: "Hola", extra: 1 }] } },
            { ...good, content: { type: "texts", items: [{ text: "Hola", language: "Spanish" }] } },
            { ...good, content: { type: "texts", items: ["Hola"], extra: 1 } },
            { ...good, content: { type: "spreadsheet", items: ["Hola"] } },
            { ...good, content: { items: ["Hola"] } },
            { ...good, content: { type: "segments", items: [{ start_ms: -1, end_ms: 5, text: "Hola" }] } },
            { ...good, content: { type: "segments", items: [{ start_ms: 1.5, end_ms: 5, text: "Hola" }] } },
            { ...good, content: { type: "segments", items: [{ start_ms: 6, end_ms: 5, text: "Hola" }] } },
            { ...good, content: { type: "segments", items: [{ start_ms: 0, end_ms: 1e20, text: "Hola" }] } },
            { ...good, content: { type: "segments", items: [{ start_ms: "0", end_ms: 5, text: "Hola" }] } },
            { ...good, content: { type: "segments", items: [{ start_ms: 0, end_ms: 5 }] } },
            { ...good, content: { type: "document", format: "plain", text: "" } },
            { ...good, content: { type: "document", format: "pdf", text: "Hola" } },
            { source_language: "es", target_languages: ["en"] },
        ];

        for (const body of bodies) {
            const answer = await ask(body);

            expect([answer.status, answer.json?.code, answer.type], JSON.stringify(body)).toEqual([400, "invalid_request", "application/problem+json; charset=utf-8"]);
            expect(answer.problems, JSON.stringify(body)).toEqual([]);
        }

        for (const body of [{ source_language: "es", target_language: "en", texts: [] }, { source_language: "es", target_language: "en", texts: [{ text: "Hola" }] }, { source_language: "es", target_language: "en", texts: ["Hola"], extra: 1 }, { source_language: "es", texts: ["Hola"] }]) {
            const answer = await send("POST", "/v1/translate", "/v1/translate", keys.writer!, body);

            expect([answer.status, answer.json?.code, answer.problems], JSON.stringify(body)).toEqual([400, "invalid_request", []]);
        }

        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("takes a body only as JSON: 415 for any other content type, 400 for broken JSON and 413 above the limit", async () => {
        for (const [url, body] of [["/v1/translations", good], ["/v1/translate", { source_language: "es", target_language: "en", texts: ["Hola"] }]] as const) {
            const plain = await send("POST", url, url, keys.writer!, JSON.stringify(body), "text/plain");
            const form = await send("POST", url, url, keys.writer!, "source_language=es", "application/x-www-form-urlencoded");
            const broken = await send("POST", url, url, keys.writer!, "{\"source_language\":", "application/json");
            const huge = await send("POST", url, url, keys.writer!, Buffer.alloc(16 * 1024 * 1024 + 1, 32), "application/json");

            expect([plain.status, plain.json.code, plain.json.title]).toEqual([415, "unsupported_media_type", "Unsupported media type"]);
            expect([form.status, form.json.code]).toEqual([415, "unsupported_media_type"]);
            expect([broken.status, broken.json.code]).toEqual([400, "invalid_request"]);
            expect([huge.status, huge.json.code]).toEqual([413, "payload_too_large"]);
            expect([...plain.problems, ...form.problems, ...broken.problems, ...huge.problems]).toEqual([]);
        }

        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("refuses with 400 a query parameter the route does not take", async () => {
        const created = await ask(good);
        const uuid = created.json.uuid as string;
        const answers = [
            await send("GET", `/v1/translations/${uuid}?extra=1`, one, keys.writer!),
            await send("DELETE", `/v1/translations/${uuid}?extra=1`, one, keys.writer!),
            await send("POST", "/v1/translations?extra=1", "/v1/translations", keys.writer!, good),
            await send("POST", "/v1/translate?extra=1", "/v1/translate", keys.writer!, { source_language: "es", target_language: "en", texts: ["Hola"] }),
            await send("GET", "/v1/translations?extra=1", "/v1/translations", keys.writer!),
            await send("GET", `/v1/translations/${uuid}/targets/en/result?extra=1`, result, keys.writer!),
        ];

        expect(answers.map((answer) => [answer.status, answer.json.code])).toEqual(Array.from({ length: 6 }, () => [400, "invalid_request"]));
        expect(answers.flatMap((answer) => answer.problems)).toEqual([]);
        expect((await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid } })).status).toBe("QUEUED");
    });

    it("refuses with 400 a page, a limit, a filter or a cursor outside the contract, and a cursor it did not write", async () => {
        const cursorOf = (position: Record<string, string>) => CursorUtils.encode(position);
        const queries = [
            "page=0", "page=-1", "page=abc", "page=1.5", "page=1e20", "page=", "page=1&page=2", "page=0x10", "page=1e1", "page=%207", "page=+2",
            "limit=0", "limit=201", "limit=abc", "limit=", "limit[a]=1", "limit=0x10", "limit=1e1",
            "reference=a%00b",
            "status=bogus", "status=COMPLETED", "status=completed&status=failed", "status[]=completed",
            `reference=${"x".repeat(201)}`,
            "page=1&cursor=",
            "cursor=x", `cursor=${"a".repeat(513)}`,
            `cursor=${cursorOf({ created_at: "yesterday", uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e" })}`,
            `cursor=${cursorOf({ created_at: "2026-12-11T09:00:00.000Z", uuid: "x" })}`,
            `cursor=${cursorOf({ created_at: "2026-12-11T09:00:00.000Z" })}`,
            `cursor=${Buffer.from("[1,2]").toString("base64url")}`,
        ];

        for (const query of queries) {
            const answer = await send("GET", `/v1/translations?${query}`, "/v1/translations", keys.writer!);

            expect([answer.status, answer.json?.code, answer.problems], query).toEqual([400, "invalid_request", []]);
        }
    });

    it("keeps the HAL shape on every page, past the end and read by cursor", async () => {
        for (let index = 0; index < 3; index++) await ask(good);

        const past = await send("GET", "/v1/translations?limit=1&page=5", "/v1/translations", keys.writer!);
        const seen: string[] = [];
        let next: string | undefined = "/v1/translations?limit=1&cursor=";
        let pages = 0;

        while (next) {
            const page = await send("GET", next, "/v1/translations", keys.writer!);

            expect(page.problems).toEqual([]);
            expect(page.json.pagination).not.toHaveProperty("total");
            seen.push(...(page.json.data as Json[]).map((item) => item.uuid as string));
            next = page.json._links.next?.href.replace("http://service.test", "");
            pages++;
        }

        expect(past.problems).toEqual([]);
        expect(past.json).toMatchObject({ data: [], pagination: { page: 5, limit: 1, total: 3, totalPages: 3, hasNext: false, hasPrev: true } });
        expect(past.json._links.prev.href).toMatch(/page=3&limit=1$/);
        expect(past.json._links).not.toHaveProperty("next");
        expect(pages).toBe(3);
        expect(new Set(seen).size).toBe(3);
    });

    it("answers 401 without a valid credential and 403 without the scope of the route", async () => {
        const created = await ask(good);
        const uuid = created.json.uuid as string;
        const routes: ["GET" | "POST" | "DELETE", string, string, unknown?][] = [
            ["GET", "/v1/translations", "/v1/translations"],
            ["POST", "/v1/translations", "/v1/translations", good],
            ["GET", `/v1/translations/${uuid}`, one],
            ["DELETE", `/v1/translations/${uuid}`, one],
            ["GET", `/v1/translations/${uuid}/targets/en/result`, result],
            ["POST", "/v1/translate", "/v1/translate", { source_language: "es", target_language: "en", texts: ["Hola"] }],
            ["GET", "/v1/routes", "/v1/routes"],
            ["GET", "/v1/languages", "/v1/languages"],
            ["GET", "/v1/operations/engine", "/v1/operations/engine"],
            ["GET", "/v1/operations/queue", "/v1/operations/queue"],
            ["GET", "/v1/operations/metrics", "/v1/operations/metrics"],
        ];
        const junk: TestKey[] = [
            { id: "none", token: "", header: { authorization: "" } },
            { id: "basic", token: "", header: { authorization: "Basic d3JpdGVyOnNlY3JldA" } },
            { id: "empty", token: "", header: { authorization: "Bearer " } },
            { id: "jwt", token: "", header: { authorization: "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0." } },
            { id: "forged", token: "", header: { authorization: `Bearer svk_writer.${"A".repeat(43)}` } },
            { id: "unknown", token: "", header: { authorization: `Bearer svk_nobody.${"A".repeat(43)}` } },
            keys.expired!,
        ];

        for (const [method, url, route, body] of routes) {
            for (const key of junk) {
                const answer = await send(method, url, route, key, body);

                expect([answer.status, answer.json.code, answer.problems], `${method} ${url} ${key.id}`).toEqual([401, "unauthorized", []]);
            }
        }

        for (const [method, url, route, body] of routes.filter(([method]) => method !== "GET")) {
            const answer = await send(method, url, route, keys.reader!, body);

            expect([answer.status, answer.json.code, answer.problems], `${method} ${url}`).toEqual([403, "insufficient_scope", []]);
        }

        expect((await send("GET", "/v1/operations/queue", "/v1/operations/queue", keys.writer!)).status).toBe(403);
        expect((await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid } })).status).toBe("QUEUED");
    });

    it("stops taking a key at its expiry, even while it is remembered", async () => {
        keys = await writeKeys(keySpecs(3000));
        await new Promise((resolve) => setTimeout(resolve, 1100));

        expect((await send("GET", "/v1/routes", "/v1/routes", keys.soon!)).status).toBe(200);
        expect((await send("GET", "/v1/routes", "/v1/routes", keys.soon!)).status).toBe(200);

        await new Promise((resolve) => setTimeout(resolve, 2300));

        const late = await send("GET", "/v1/routes", "/v1/routes", keys.soon!);

        expect([late.status, late.json.code]).toEqual([401, "unauthorized"]);
    });

    it("refuses a request.uuid another requester used, and the cancellation of a request of another, even to one that may read every request", async () => {
        const body = { ...good, request: { uuid: "3f0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a12" } };
        const first = await ask(body);
        const again = await ask(body);
        const stranger = await ask(body, keys.other!);
        const everyone = await ask({ ...body, content: { type: "texts", items: ["Otro texto"] } }, keys.everyone!);

        await app.get(RequestsService).submitOrder(TranslateContentOrderSchema.parse({ uuid: "9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e", fired_at: "2026-12-11T09:00:00.000Z", request: { uuid: "4a0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a13" }, ...good }));

        const ordered = await ask({ ...good, request: { uuid: "4a0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a13" } }, keys.everyone!);

        const cancelByEveryone = await send("DELETE", `/v1/translations/${body.request.uuid}`, one, keys.everyone!);
        const cancelOrderByEveryone = await send("DELETE", "/v1/translations/4a0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a13", one, keys.everyone!);
        const cancelByStranger = await send("DELETE", `/v1/translations/${body.request.uuid}`, one, keys.other!);

        expect([cancelByEveryone.status, cancelOrderByEveryone.status, cancelByStranger.status]).toEqual([404, 404, 404]);
        expect([...cancelByEveryone.problems, ...cancelOrderByEveryone.problems, ...cancelByStranger.problems]).toEqual([]);
        expect((await app.get(PrismaService).request.findMany({ select: { status: true } })).map((row) => row.status)).toEqual(["QUEUED", "QUEUED"]);
        expect([first.status, again.status, stranger.status, everyone.status, ordered.status]).toEqual([201, 200, 409, 409, 409]);
        expect([stranger.json.code, everyone.json.code, ordered.json.code]).toEqual(["request_uuid_taken", "request_uuid_taken", "request_uuid_taken"]);
        expect([first, again, stranger, everyone, ordered].flatMap((answer) => answer.problems)).toEqual([]);
        expect((await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid: body.request.uuid } })).content).toEqual({ type: "texts", items: [{ text: "Hola" }] });
    });

    it("creates one request when the same request.uuid is asked for at once, and refuses it to a second requester racing the first", async () => {
        const body = { ...good, request: { uuid: "5c0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a14" } };
        const same = await Promise.all(Array.from({ length: 6 }, async () => await ask(body)));
        const raced = await Promise.all([ask({ ...good, request: { uuid: "6d0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a15" } }), ask({ ...good, request: { uuid: "6d0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a15" } }, keys.other!)]);
        const prisma = app.get(PrismaService);

        expect(same.map((answer) => answer.status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
        expect(raced.map((answer) => answer.status).sort()).toEqual([201, 409]);
        expect(await prisma.request.count()).toBe(2);
        expect(await prisma.target.count()).toBe(2);
        expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSLATION_PLAN } })).toBe(2);
    });

    it("cancels once however many cancellations arrive at once, and withdraws every queued job, the plan included", async () => {
        const created = await ask({ ...good, request: { reference: "example-100010" } });
        const uuid = created.json.uuid as string;
        const answers = await Promise.all(Array.from({ length: 4 }, async () => await send("DELETE", `/v1/translations/${uuid}`, one, keys.writer!)));
        const prisma = app.get(PrismaService);

        expect(answers.map((answer) => [answer.status, answer.json.status])).toEqual(Array.from({ length: 4 }, () => [202, "canceled"]));
        expect(answers.flatMap((answer) => answer.problems)).toEqual([]);
        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["translation_canceled"]);
        expect(await prisma.processQueue.findMany({ where: { type: ProcessType.TRANSLATION_PLAN }, select: { status: true, dedupeKey: true } })).toEqual([{ status: ProcessStatus.CANCELED, dedupeKey: null }]);
        expect(await drainQueue(app)).toEqual([]);
    });

    it("drops the answer of a block that was being translated when its request was canceled", async () => {
        const created = await ask({ ...good, content: { type: "texts", items: ["Hola", "Adiós"] } });
        const uuid = created.json.uuid as string;
        const prisma = app.get(PrismaService);

        await drainQueue(app, [ProcessType.TRANSLATION_PLAN]);
        engine.hangs = 1;
        engine.hangMs = 1500;

        const running = drainQueue(app, [ProcessType.TRANSLATION_BLOCK]);

        await new Promise((resolve) => setTimeout(resolve, 400));

        const canceled = await send("DELETE", `/v1/translations/${uuid}`, one, keys.writer!);

        await running;
        await drainQueue(app);

        expect([canceled.status, canceled.json.status]).toEqual([202, "canceled"]);
        expect(await prisma.result.count()).toBe(0);
        expect(await prisma.block.findMany({ select: { status: true, items: true, translations: true } })).toEqual([{ status: "CANCELED", items: null, translations: null }]);
        expect((await outboxEvents(app)).map((event) => event.name).filter((name) => name !== "translation_started")).toEqual(["translation_canceled"]);
        expect((await send("GET", `/v1/translations/${uuid}`, one, keys.writer!)).json).toMatchObject({ status: "canceled", targets: [{ language: "en", status: "canceled" }] });
        expect((await send("GET", `/v1/translations/${uuid}/targets/en/result`, result, keys.writer!)).json.code).toBe("result_canceled");
    });

    it("leaves an ended translation as it is when it is canceled, results included", async () => {
        const created = await ask(good);
        const uuid = created.json.uuid as string;

        await drainQueue(app);

        const canceled = await send("DELETE", `/v1/translations/${uuid}`, one, keys.writer!);
        const read = await send("GET", `/v1/translations/${uuid}/targets/en/result`, result, keys.writer!);

        expect([canceled.status, canceled.json.status, canceled.problems]).toEqual([202, "completed", []]);
        expect([read.status, read.json.target.content.items]).toEqual([200, [{ text: "en: Hola" }]]);
        expect((await outboxEvents(app)).map((event) => event.name)).not.toContain("translation_canceled");
    });

    it("answers 410 for a result past its expiry at once, before the retention job deletes it", async () => {
        const created = await ask(good);
        const uuid = created.json.uuid as string;

        await drainQueue(app);
        await app.get(PrismaService).$executeRaw`UPDATE "translation"."result" SET "expires_at" = now() - interval '1 second'`;

        const answer = await send("GET", `/v1/translations/${uuid}/targets/en/result?format=text`, result, keys.writer!);

        expect([answer.status, answer.json.code, answer.problems]).toEqual([410, "result_expired", []]);
    });

    it("gives an empty request.reference back unchanged, in the API and in every event", async () => {
        const created = await ask({ ...good, target_languages: ["en", "it"], request: { reference: "" } });

        engine.missing.add("es>it");
        await drainQueue(app);

        const events = await outboxEvents(app);

        expect(created.json.reference).toBe("");
        expect(events.length).toBeGreaterThanOrEqual(4);
        expect(events.map((event) => (event.payload.request as Json).reference)).toEqual(events.map(() => ""));
    });

    it("keeps text in any script, and refuses with 422 what the database cannot store", async () => {
        const texts = ["Ñandú", "😀 emoji", "العربية", "中文", "zero​width", "é"];
        const created = await ask({ ...good, content: { type: "texts", items: texts } });
        const raw = async (payload: string) => await send("POST", "/v1/translations", "/v1/translations", keys.writer!, payload);

        await drainQueue(app);

        const read = await send("GET", `/v1/translations/${created.json.uuid}/targets/en/result`, result, keys.writer!);
        const refused = [
            await raw("{\"source_language\":\"es\",\"target_languages\":[\"en\"],\"content\":{\"type\":\"texts\",\"items\":[\"a\\u0000b\"]}}"),
            await raw("{\"source_language\":\"es\",\"target_languages\":[\"en\"],\"content\":{\"type\":\"texts\",\"items\":[\"a\\ud800b\"]}}"),
            await raw("{\"request\":{\"reference\":\"a\\u0000\"},\"source_language\":\"es\",\"target_languages\":[\"en\"],\"content\":{\"type\":\"texts\",\"items\":[\"ab\"]}}"),
        ];

        expect((read.json.target.content.items as Json[]).map((item) => item.text)).toEqual(texts.map((text) => `en: ${text}`));
        expect(refused.map((answer) => [answer.status, answer.json.code, answer.problems])).toEqual(Array.from({ length: 3 }, () => [422, "content_invalid", []]));
    });
});
