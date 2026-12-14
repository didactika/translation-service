import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { OpenApiContract } from "../support/contract";
import type { RecordedAnswer } from "../support/types/contract.types";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";

describe("the OpenAPI contract", () => {
    const contract = new OpenApiContract();
    const engine = new FakeEngine();
    const answers: RecordedAnswer[] = [];
    let app: NestFastifyApplication;
    let admin: TestKey;
    let reader: TestKey;
    let stranger: TestKey;

    beforeAll(async () => {
        const keys = await writeKeys([{ id: "admin" }, { id: "reader", scopes: ["translations:read"] }, { id: "stranger", scopes: ["translations:read", "translations:write"] }]);

        admin = keys.admin!;
        reader = keys.reader!;
        stranger = keys.stranger!;
        await engine.start();
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    const call = async (method: "GET" | "POST" | "DELETE", url: string, route: string, key: TestKey | null, body?: unknown): Promise<RecordedAnswer> => {
        const response = await app.inject({
            method,
            url,
            headers: { ...(key ? key.header : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
            payload: body === undefined ? undefined : JSON.stringify(body),
        });
        const contentType = String(response.headers["content-type"] ?? "");
        const answer = { method, route, status: response.statusCode, contentType, body: contentType.includes("json") && response.body ? JSON.parse(response.body) : response.body };

        answers.push(answer);

        return answer;
    };

    it("answers every operation as the contract describes", async () => {
        const list = "/v1/translations";
        const one = "/v1/translations/{uuid}";
        const result = "/v1/translations/{uuid}/targets/{language}/result";
        const segments = { request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", reference: "course-2026/unit-01" }, source_language: "es", target_languages: ["en"], content: { type: "segments", items: [{ start_ms: 0, end_ms: 900, text: "Hola." }] } };
        const document = { source_language: "es", target_languages: ["en"], content: { type: "document", format: "html", text: "<p>Hola</p>" } };

        engine.missing.add("es>it");
        await call("GET", "/health/live", "/health/live", null);
        await call("GET", "/health/ready", "/health/ready", null);
        await call("GET", list, list, null);
        await call("POST", list, list, reader, segments);
        await call("POST", list, list, admin, { source_language: "es" });
        await call("POST", list, list, admin, { ...segments, request: {}, target_languages: Array.from({ length: 21 }, (_, index) => `x${String.fromCharCode(97 + index)}`) });

        const created = await call("POST", list, list, admin, segments);
        const uuid = (created.body as { uuid: string }).uuid;
        const page = await call("POST", list, list, admin, document);

        await call("POST", list, list, admin, segments);
        await call("POST", list, list, stranger, segments);
        await call("GET", `/v1/translations/${uuid}/targets/en/result`, result, admin);
        await drainQueue(app);
        await call("GET", `${list}?limit=10&status=completed&reference=course-2026%2Funit-01`, list, admin);
        await call("GET", `${list}?cursor=eyJjcmVhdGVkX2F0IjoiMjA5OS0wMS0wMVQwMDowMDowMC4wMDBaIiwidXVpZCI6ImZmZmZmZmZmLWZmZmYtNGZmZi04ZmZmLWZmZmZmZmZmZmZmZiJ9&limit=1`, list, admin);
        await call("GET", `${list}?page=2&limit=1`, list, admin);
        await call("GET", `${list}?page=1&cursor=x`, list, admin);
        await call("GET", `/v1/translations/${uuid}`, one, reader);
        await call("GET", "/v1/translations/00000000-0000-4000-8000-000000000000", one, admin);
        await call("GET", `/v1/translations/${uuid}/targets/en/result`, result, admin);
        await call("GET", `/v1/translations/${uuid}/targets/en/result?format=vtt`, result, admin);
        await call("GET", `/v1/translations/${uuid}/targets/en/result?format=srt`, result, admin);
        await call("GET", `/v1/translations/${uuid}/targets/en/result?format=text`, result, admin);
        await call("GET", `/v1/translations/${uuid}/targets/de/result`, result, admin);
        await call("GET", `/v1/translations/${(page.body as { uuid: string }).uuid}/targets/en/result?format=text`, result, admin);
        await call("GET", `/v1/translations/${(page.body as { uuid: string }).uuid}/targets/en/result?format=vtt`, result, admin);
        await app.get(PrismaService).result.deleteMany({ where: { requestUuid: uuid } });
        await call("GET", `/v1/translations/${uuid}/targets/en/result`, result, admin);
        await call("DELETE", `/v1/translations/${uuid}`, one, admin);
        await call("DELETE", "/v1/translations/00000000-0000-4000-8000-000000000000", one, admin);
        await call("POST", "/v1/translate", "/v1/translate", admin, { source_language: "es", target_language: "en", texts: ["Guardar", "Cancelar"] });
        await call("POST", "/v1/translate", "/v1/translate", admin, { source_language: "es", target_language: "it", texts: ["Guardar"] });
        await call("POST", "/v1/translate", "/v1/translate", admin, { source_language: "es", target_language: "en", texts: ["x".repeat(10_001)] });
        engine.busy = 1;
        await call("POST", "/v1/translate", "/v1/translate", admin, { source_language: "es", target_language: "en", texts: ["Guardar"] });
        await call("GET", "/v1/routes", "/v1/routes", reader);
        await call("GET", "/v1/languages", "/v1/languages", reader);
        for (const document of ["openapi.json", "openapi.yaml", "asyncapi.json", "asyncapi.yaml"]) {
            await call("GET", `/v1/${document}`, `/v1/${document}`, reader);
            await call("GET", `/v1/${document}`, `/v1/${document}`, null);
        }

        await call("GET", "/v1/operations/engine", "/v1/operations/engine", admin);
        await call("GET", "/v1/operations/engine", "/v1/operations/engine", reader);
        await call("GET", "/v1/operations/queue", "/v1/operations/queue", admin);
        await call("GET", "/v1/operations/metrics", "/v1/operations/metrics", admin);
        await engine.stop();
        await call("GET", "/v1/languages", "/v1/languages", reader);
        await call("GET", "/v1/routes", "/v1/routes", reader);
        await engine.start();

        const problems = answers.flatMap((answer) => contract.check(answer));

        expect(answers.map((answer) => `${answer.method} ${answer.route} ${answer.status}`)).toEqual(expect.arrayContaining([
            "GET /v1/translations/{uuid}/targets/{language}/result 410",
            "GET /v1/translations/{uuid}/targets/{language}/result 422",
            "POST /v1/translate 503",
        ]));
        expect(problems).toEqual([]);
    });

    it("has every route of the service and no route the service lacks", () => {
        const served = new Set(answers.map((answer) => `${answer.method} ${answer.route}`));
        const declared = contract.operations();

        expect(declared.filter((operation) => !served.has(operation))).toEqual([]);
        expect([...served].filter((operation) => !declared.includes(operation))).toEqual([]);
    });
});
