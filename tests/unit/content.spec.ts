import type { ProcessQueue } from "@prisma/client";
import { describe, expect, it } from "vitest";
import ContentParts from "../../src/modules/assembly/content-parts";
import BlockPlanner from "../../src/modules/content/block-planner";
import ContentUnitsBuilder from "../../src/modules/content/content-units";
import DocumentCodec from "../../src/modules/content/document-codec";
import { EngineError } from "../../src/modules/engine/engine.error";
import { TranslateContentOrderSchema, TranslationBodySchema } from "../../src/modules/requests/request.schemas";
import EngineOutcomes from "../../src/modules/translation/engine-outcomes";
import { BlockRunner } from "../../src/modules/translation/block.runner";
import StorableTextUtils from "../../src/shared/utils/storable-text.utils";
import type { DocumentFormat, Unit } from "../../src/types/translation/translation.types";

const roundTrip = (format: DocumentFormat, text: string, translate: (slot: string) => string = (slot) => slot.toUpperCase()) => {
    const parsed = DocumentCodec.parse(format, text);

    return { parsed, rendered: DocumentCodec.render(format, parsed, parsed.slots.map(translate)) };
};

describe("documents", () => {
    it("gives a document back exactly when nothing is translated", () => {
        const markdown = "# Title\n\nA paragraph with `code` and a [link](https://docs.example.org/a).\n\n```js\nconst x = 1;\n```\n\n- item one\n- [x] done\n\n| a | b |\n|---|---|\n| one | two |\n";
        const html = "<p class=\"intro\">Hello &amp; welcome</p><script>var a = '<b>';</script><pre>keep  this</pre>";

        for (const [format, text] of [["plain", "Line one\n\n  Line two  \n"], ["markdown", markdown], ["html", html]] as const) {
            const parsed = DocumentCodec.parse(format, text);

            expect(DocumentCodec.render(format, parsed, parsed.slots)).toBe(text);
        }
    });

    it("translates the text of Markdown and keeps its markup, code and link targets", () => {
        const { parsed, rendered } = roundTrip("markdown", "## Getting started\n\nRead [the guide](https://docs.example.org/guide) first.\n\n```sh\nnpm run build\n```\n\n1. Install it\n> A quote\n");

        expect(parsed.slots).toEqual(["Getting started", "Read", "the guide", "first.", "Install it", "A quote"]);
        expect(rendered).toBe("## GETTING STARTED\n\nREAD [THE GUIDE](https://docs.example.org/guide) FIRST.\n\n```sh\nnpm run build\n```\n\n1. INSTALL IT\n> A QUOTE\n");
    });

    it("translates the cells of Markdown tables and keeps their separators", () => {
        const { rendered } = roundTrip("markdown", "| Name | Role |\n|------|------|\n| Ana | Teacher |\n");

        expect(rendered).toBe("| NAME | ROLE |\n|------|------|\n| ANA | TEACHER |\n");
    });

    it("translates the text nodes of HTML, decoding and escaping entities, and keeps code and scripts", () => {
        const { parsed, rendered } = roundTrip("html", "<h1>Tom &amp; Jerry</h1>\n<p>Fast <b>and</b> safe.</p><code>keep me</code><script>let s = 'x';</script>");

        expect(parsed.slots).toEqual(["Tom & Jerry", "Fast", "and", "safe."]);
        expect(rendered).toBe("<h1>TOM &amp; JERRY</h1>\n<p>FAST <b>AND</b> SAFE.</p><code>keep me</code><script>let s = 'x';</script>");
    });

    it("decodes a numeric entity that names no character, or names NUL, as U+FFFD instead of throwing", () => {
        const { parsed } = roundTrip("html", "<p>a&#x110000;b &#0; c&#xD800;d &#99999999999999999999; e&#233;</p>");

        expect(parsed.slots).toEqual(["a\uFFFDb \uFFFD c\uFFFDd \uFFFD e\u00e9"]);
        expect(StorableTextUtils.isStorable(parsed.slots)).toBe(true);
    });

    it("takes apart a line with long runs of spaces in linear time", () => {
        const text = `Hola${" ".repeat(100_000)}x${" ".repeat(100_000)}!`;
        const started = Date.now();
        const { parsed, rendered } = roundTrip("plain", text, (slot) => slot);

        expect(Date.now() - started).toBeLessThan(1000);
        expect(parsed.slots).toEqual(["Hola x !"]);
        expect(rendered).toBe("Hola x !");
    });

    it("keeps pieces without letters as they are", () => {
        expect(DocumentCodec.parse("plain", "2026\n---\nOne").slots).toEqual(["One"]);
    });
});

describe("storable text", () => {
    it("finds and replaces NUL and lone halves of surrogate pairs, in strings and keys, and leaves whole pairs", () => {
        const bad = { items: [{ text: `a${String.fromCharCode(0)}b` }, "\ud800x"], ["k\udc00"]: 1 };

        expect(StorableTextUtils.isStorable({ items: ["Hola", "😀"] })).toBe(true);
        expect(StorableTextUtils.isStorable(bad)).toBe(false);
        expect(StorableTextUtils.sanitize(bad)).toEqual({ items: [{ text: "a\uFFFDb" }, "\uFFFDx"], ["k\uFFFD"]: 1 });
        expect(StorableTextUtils.isStorable(StorableTextUtils.sanitize(bad))).toBe(true);
    });
});

describe("units", () => {
    it("gives each unit its language, the main one when it does not say", () => {
        const { units } = ContentUnitsBuilder.of({ type: "segments", items: [{ start_ms: 0, end_ms: 900, text: "Hola" }, { start_ms: 1000, end_ms: 1900, text: "Hello", language: "en" }] }, "es");

        expect(units).toEqual([{ index: 0, text: "Hola", language: "es", start_ms: 0, end_ms: 900 }, { index: 1, text: "Hello", language: "en", start_ms: 1000, end_ms: 1900 }]);
    });

    it("puts translated units back, marking the ones left in another language", () => {
        const content = { type: "segments" as const, items: [{ start_ms: 0, end_ms: 900, text: "Hola" }, { start_ms: 1000, end_ms: 1900, text: "Kaixo", language: "eu" }] };
        const units = ContentUnitsBuilder.of(content, "es");

        expect(ContentUnitsBuilder.assemble(content, units, ["Hello", "Kaixo"], new Map([[1, "eu"]]))).toEqual({
            type: "segments",
            items: [{ start_ms: 0, end_ms: 900, text: "Hello" }, { start_ms: 1000, end_ms: 1900, text: "Kaixo", language: "eu" }],
        });
    });
});

describe("blocks", () => {
    const unit = (index: number, text: string, language = "es"): Unit => ({ index, text, language, start_ms: index * 1000, end_ms: index * 1000 + 900 });

    it("cuts segments into runs of one language, in order", () => {
        const units = [unit(0, "Uno."), unit(1, "Dos."), unit(2, "Three.", "en"), unit(3, "Cuatro.")];

        expect(BlockPlanner.plan(units, true, 10)).toEqual([{ index: 0, source: "es", units: [0, 1] }, { index: 1, source: "en", units: [2] }, { index: 2, source: "es", units: [3] }]);
    });

    it("cuts long runs after the end of a sentence when there is one near the limit", () => {
        const units = Array.from({ length: 12 }, (_, index) => unit(index, index === 8 ? "fin." : "sigue"));
        const blocks = BlockPlanner.plan(units, true, 10);

        expect(blocks.map((block) => block.units.length)).toEqual([9, 3]);
    });

    it("groups texts by language whatever their order", () => {
        const units = [unit(0, "a"), unit(1, "b", "en"), unit(2, "c"), unit(3, "d", "en")];

        expect(BlockPlanner.plan(units, false, 10)).toEqual([{ index: 0, source: "es", units: [0, 2] }, { index: 1, source: "en", units: [1, 3] }]);
    });
});

describe("parts", () => {
    const shell = { request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, target: { language: "en", part: { index: 999_999, count: 999_999 } }, metrics: { duration_ms: 1 } };

    it("cuts segments into ordered parts under the limit that join back", () => {
        const items = Array.from({ length: 60 }, (_, index) => ({ start_ms: index * 1000, end_ms: index * 1000 + 900, text: `Segment number ${index} of the example.` }));
        const parts = ContentParts.split({ type: "segments", items }, shell, 1200);

        expect(parts.length).toBeGreaterThan(3);
        expect(parts.flatMap((part) => (part.type === "segments" ? part.items : []))).toEqual(items);
    });

    it("cuts a document by whole lines, and long lines by characters", () => {
        const text = `${"Una línea corta.\n".repeat(80)}${"x".repeat(3000)}\nfin\n`;
        const parts = ContentParts.split({ type: "document", format: "plain", text }, shell, 1000);

        expect(parts.map((part) => (part.type === "document" ? part.text : "")).join("")).toBe(text);
        expect(parts.every((part) => Buffer.byteLength(JSON.stringify({ uuid: "00000000-0000-0000-0000-000000000000", fired_at: "2026-01-01T00:00:00.000Z", ...shell, content: part })) <= 1000)).toBe(true);
    });

    it("fingerprints items whatever the order of their keys", () => {
        const one = ContentParts.fingerprint({ type: "texts", items: [{ text: "a", language: "eu" }] });
        const other = ContentParts.fingerprint({ type: "texts", items: [{ language: "eu", text: "a" } as { text: string; language: string }] });

        expect(one).toEqual(other);
        expect(ContentParts.fingerprint({ type: "document", format: "plain", text: "abc" })).toMatchObject({ bytes: 3, item_count: 1 });
    });
});

describe("the bodies", () => {
    it("takes texts as strings or objects, and removes repeated target languages", () => {
        const body = TranslationBodySchema.parse({ source_language: "ES", target_languages: ["en", "en", "fr"], content: { type: "texts", items: ["Hola", { text: "Hello", language: "en" }] } });

        expect(body.target_languages).toEqual(["en", "fr"]);
        expect(body.content).toEqual({ type: "texts", items: [{ text: "Hola" }, { text: "Hello", language: "en" }] });
        expect(body.source_language).toBe("es");
    });

    it("refuses segments that end before they start, unknown formats and fields", () => {
        expect(TranslationBodySchema.safeParse({ source_language: "es", target_languages: ["en"], content: { type: "segments", items: [{ start_ms: 10, end_ms: 5, text: "x" }] } }).success).toBe(false);
        expect(TranslationBodySchema.safeParse({ source_language: "es", target_languages: ["en"], content: { type: "document", format: "pdf", text: "x" } }).success).toBe(false);
        expect(TranslationBodySchema.safeParse({ source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["x"] }, colour: "blue" }).success).toBe(false);
    });

    it("needs request.uuid and the envelope in an order", () => {
        const body = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", source_language: "es", target_languages: ["en"], content: { type: "texts", items: ["Hola"] } };

        expect(TranslateContentOrderSchema.safeParse({ ...body, request: {} }).success).toBe(false);
        expect(TranslateContentOrderSchema.safeParse({ ...body, request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" } }).success).toBe(true);
    });
});

describe("the errors of the engine", () => {
    const job = (details: Record<string, unknown> = {}) => ({ id: 7, attempts: 0, details: { requestUuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", language: "en", index: 0, ...details } }) as unknown as ProcessQueue;
    const policy = { outageGraceMs: 60_000, notResidentLimit: 3 };
    const NOW = Date.parse("2026-12-16T10:00:00.000Z");
    const outage = new EngineError("unavailable", "engine_unavailable", "connect ECONNREFUSED", true, 5000, true);

    it("waits without an attempt when the engine is full, tries again when it failed, fails on a pair without route", () => {
        expect(EngineOutcomes.judge(job(), new EngineError("busy", "engine_full", "Every slot is busy", true, 2000), policy, NOW)).toMatchObject({ action: "wait", waitingFor: "engine_capacity", outcome: { result: "notYet", retryAfterMs: 2000, newDetails: { waitReason: "engine_full" } } });
        expect(EngineOutcomes.judge(job(), new EngineError("unavailable", "engine_error", "The engine failed", true), policy, NOW)).toMatchObject({ action: "retry", outcome: { newDetails: { failureCode: "engine_unavailable" } } });
        expect(EngineOutcomes.judge(job(), new EngineError("rejected", "pair_unsupported", "No route", false), policy, NOW)).toEqual({ action: "fail", code: "pair_unsupported", message: "No route", retryable: false });
    });

    it("fails the target at once when the engine refuses a call it says cannot work again, whatever its code", () => {
        expect(EngineOutcomes.judge(job(), new EngineError("rejected", "invalid_request", "items must be 1 to 512 valid texts", false), policy, NOW)).toEqual({ action: "fail", code: "invalid_request", message: "items must be 1 to 512 valid texts", retryable: false });
        expect(EngineOutcomes.judge(job(), new EngineError("rejected", "example_refusal", "Try later", true), policy, NOW)).toMatchObject({ action: "retry" });
    });

    it("waits for an engine that does not answer or hangs, without spending attempts, faster during the grace of the job itself", () => {
        const first = EngineOutcomes.judge(job(), outage, policy, NOW);
        const inGrace = EngineOutcomes.judge(job({ outageSince: NOW - 30_000 }), new EngineError("unavailable", "engine_unavailable", "The engine did not answer within 1000 ms", true, 5000, true), policy, NOW);
        const pastGrace = EngineOutcomes.judge(job({ outageSince: NOW - 120_000 }), outage, policy, NOW);

        expect(first).toMatchObject({ action: "wait", waitingFor: "engine_unavailable", outcome: { result: "notYet", retryAfterMs: 5000, newDetails: { outageSince: NOW, waitReason: "engine_unavailable" } } });
        expect(inGrace).toMatchObject({ action: "wait", outcome: { retryAfterMs: 5000, newDetails: { outageSince: NOW - 30_000 } } });
        expect(pastGrace).toMatchObject({ action: "wait", outcome: { result: "notYet", retryAfterMs: 30_000 } });
        expect(EngineOutcomes.judge(job({ outageSince: NOW - 120_000 }), new EngineError("busy", "engine_full", "Every slot is busy", true, 2000), policy, NOW)).not.toMatchObject({ outcome: { newDetails: { outageSince: expect.anything() } } });
    });

    it("keeps waiting for a model the engine loads, and fails the target once it says so too many times in a row", () => {
        const notResident = new EngineError("busy", "model_not_resident", "The model is loading", true, 2000);
        const once = EngineOutcomes.judge(job(), notResident, policy, NOW);
        const twice = EngineOutcomes.judge(job({ notResidentAnswers: 1 }), notResident, policy, NOW);
        const reset = EngineOutcomes.judge(job({ notResidentAnswers: 2 }), new EngineError("busy", "engine_full", "Every slot is busy", true, 2000), policy, NOW);

        expect(once).toMatchObject({ action: "wait", outcome: { newDetails: { notResidentAnswers: 1, waitReason: "model_not_resident" } } });
        expect(twice).toMatchObject({ action: "wait", outcome: { newDetails: { notResidentAnswers: 2 } } });
        expect(EngineOutcomes.judge(job({ notResidentAnswers: 2 }), notResident, policy, NOW)).toMatchObject({ action: "fail", code: "model_not_resident", retryable: false });
        expect((reset as unknown as { outcome: { newDetails: Record<string, unknown> } }).outcome.newDetails).not.toHaveProperty("notResidentAnswers");
    });
});

describe("the answers of the engine", () => {
    const texts = [{ text: "Hola" }, { text: "Adiós" }];

    it("keeps an answer only with one translation per item and none broken", () => {
        expect(BlockRunner.problemOf(texts, { items: ["Hello", "Goodbye"], route: { model: "m", score: null }, broken: 0 }, false)).toBeNull();
        expect(BlockRunner.problemOf(texts, { items: ["Hello"], route: { model: "m", score: null }, broken: 0 }, false)).toMatch(/1 translations for 2 items/);
        expect(BlockRunner.problemOf(texts, { items: ["Hello", ""], route: { model: "m", score: null }, broken: 1 }, false)).toMatch(/broken/);
        expect(BlockRunner.problemOf(texts, { items: ["Hello", " "], route: { model: "m", score: null }, broken: 0 }, false)).toMatch(/blank translation/);
        expect(BlockRunner.problemOf([{ start_ms: 0, end_ms: 900, text: "Hola," }, { start_ms: 1000, end_ms: 1900, text: "amigos." }], { items: ["Hello, friends.", ""], route: { model: "m", score: null }, broken: 0 }, true)).toBeNull();
    });
});
