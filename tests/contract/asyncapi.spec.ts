import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { PrismaService } from "../../src/database/prisma.service";
import { CancelTranslationOrderSchema, TranslateContentOrderSchema } from "../../src/modules/requests/request.schemas";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import ClosedSchemas from "../support/closed-schemas";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/common.types";

describe("the AsyncAPI contract", () => {
    const document = parse(readFileSync(path.join(process.cwd(), "docs", "api", "asyncapi.yaml"), "utf8")) as Json;
    const components = document.components as Json;
    const messages = components.messages as Record<string, { name: string; tags: { $ref: string }[]; payload: Json; examples?: { payload: Json }[] }>;
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let admin: TestKey;

    addFormats(ajv);
    ajv.addSchema({ $id: "contract", components: ClosedSchemas.of(components) });

    const rewrite = (node: unknown): unknown => {
        if (Array.isArray(node)) return node.map(rewrite);
        if (node === null || typeof node !== "object") return node;

        return Object.fromEntries(Object.entries(node as Json).map(([key, value]) => [key, key === "$ref" && typeof value === "string" ? `contract${value}` : rewrite(value)]));
    };
    const validatorOf = (name: string) => {
        const message = Object.values(messages).find((one) => one.name === name);

        if (!message) throw new Error(`${name} is not in the contract`);

        return ajv.compile(rewrite(ClosedSchemas.of(message.payload)) as Json);
    };
    const isEvent = (message: { tags: { $ref: string }[] }): boolean => message.tags.some((tag) => tag.$ref.endsWith("/event"));

    beforeAll(async () => {
        admin = (await writeKeys([{ id: "admin" }])).admin!;
        await engine.start();
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    it("validates its own examples", () => {
        for (const message of Object.values(messages)) {
            const validate = validatorOf(message.name);

            for (const example of message.examples ?? []) expect(validate(example.payload), `${message.name}: ${JSON.stringify(validate.errors)}`).toBe(true);
        }
    });

    it("takes every order example as the subscriber reads it", () => {
        for (const example of messages.TranslateContent!.examples ?? []) expect(TranslateContentOrderSchema.safeParse(example.payload).success).toBe(true);
        for (const example of messages.CancelTranslation!.examples ?? []) expect(CancelTranslationOrderSchema.safeParse(example.payload).success).toBe(true);
    });

    it("takes and refuses the same orders as the subscriber, field by field", () => {
        const base = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } };
        const translations: Json[] = [
            base,
            { ...base, extra: 1 },
            { ...base, request: { ...base.request, reference: "", priority: "low" } },
            { ...base, request: { ...base.request, extra: 1 } },
            { ...base, request: {} },
            { ...base, request: { uuid: "not-a-uuid" } },
            { ...base, request: { ...base.request, reference: "x".repeat(201) } },
            { ...base, request: { ...base.request, priority: "urgent" } },
            { ...base, content: { ...base.content, extra: 1 } },
            { ...base, content: { type: "texts", items: [{ text: "Hola", extra: 1 }] } },
            { ...base, content: { type: "texts", items: [{ text: "Hola", language: "Spanish" }] } },
            { ...base, content: { type: "texts", items: [] } },
            { ...base, content: { type: "segments", items: [{ start_ms: 0, end_ms: 900, text: "Hola", extra: 1 }] } },
            { ...base, content: { type: "segments", items: [{ start_ms: -1, end_ms: 900, text: "Hola" }] } },
            { ...base, content: { type: "document", format: "html", text: "<p>Hola</p>", extra: 1 } },
            { ...base, content: { type: "document", format: "pdf", text: "Hola" } },
            { ...base, content: { type: "document", format: "plain", text: "" } },
            { ...base, source_language: "english" },
            { ...base, target_languages: [] },
            { ...base, target_languages: ["e"] },
            { ...base, fired_at: "yesterday" },
            { ...base, uuid: "not-a-uuid" },
        ];
        const cancellations: Json[] = [
            { uuid: base.uuid, fired_at: base.fired_at, request: { uuid: base.request.uuid } },
            { uuid: base.uuid, fired_at: base.fired_at, request: { uuid: base.request.uuid, extra: 1 }, extra: 1 },
            { uuid: base.uuid, fired_at: base.fired_at, request: {} },
            { uuid: base.uuid, fired_at: base.fired_at },
        ];
        const written = new Ajv2020({ strict: false, allErrors: true });

        addFormats(written);
        written.addSchema({ $id: "contract", components });

        const translate = written.compile(rewrite(messages.TranslateContent!.payload) as Json);
        const cancel = written.compile(rewrite(messages.CancelTranslation!.payload) as Json);

        expect(TranslateContentOrderSchema.safeParse({ ...base, request: { ...base.request, extra: 1 }, content: { type: "texts", items: [{ text: "Hola", extra: 1 }], extra: 1 } }).success).toBe(true);

        for (const payload of translations) expect(TranslateContentOrderSchema.safeParse(payload).success, JSON.stringify(payload)).toBe(translate(payload));
        for (const payload of cancellations) expect(CancelTranslationOrderSchema.safeParse(payload).success, JSON.stringify(payload)).toBe(cancel(payload));
    });

    it("describes every event the service publishes, as it publishes it", async () => {
        const ask = async (body: Json) => {
            const response = await app.inject({ method: "POST", url: "/v1/translations", headers: { ...admin.header, "content-type": "application/json" }, payload: JSON.stringify(body) });

            return (JSON.parse(response.body) as { uuid: string }).uuid;
        };

        engine.missing.add("es>it");
        await ask({ request: { reference: "example-100001" }, source_language: "es", target_languages: ["en", "it"], content: { type: "segments", items: [{ start_ms: 0, end_ms: 900, text: "Hola." }, { start_ms: 1000, end_ms: 1900, text: "Kaixo.", language: "eu" }] } });
        await ask({ source_language: "es", target_languages: ["pt"], content: { type: "document", format: "markdown", text: "# Hola\n" } });
        await ask({ source_language: "es", target_languages: ["fr"], content: { type: "texts", items: ["Hola", { text: "Hello", language: "en" }] } });

        const canceled = await ask({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } });

        await app.inject({ method: "DELETE", url: `/v1/translations/${canceled}`, headers: admin.header });
        await drainQueue(app);
        await app.get(RequestsService).submitOrder(TranslateContentOrderSchema.parse({ uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c" }, source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["x".repeat(20_001)] } }));

        const prisma = app.get(PrismaService);
        const job = await prisma.processQueue.create({ data: { type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { target: "result" } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details });

        const events = await outboxEvents(app);
        const problems = events.flatMap((event) => {
            const validate = validatorOf(event.name);

            return validate(event.payload) ? [] : [`${event.name}: ${JSON.stringify(validate.errors)}`];
        });
        const published = new Set(events.map((event) => event.name));
        const declared = Object.values(messages).filter(isEvent).map((message) => message.name);

        expect(problems).toEqual([]);
        expect(declared.filter((name) => !published.has(name))).toEqual([]);
        expect([...published].filter((name) => !declared.includes(name))).toEqual([]);
    });
});
