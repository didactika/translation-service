import http from "node:http";
import type { FakeCall } from "./types/fake-engine.types";

/** The port the tests reach the fake engine on; `ENGINE_URL` points at it. */
export const FAKE_ENGINE_PORT = 58091;

/** The token the tests share with the fake engine; `ENGINE_TOKEN` holds it. */
export const FAKE_ENGINE_TOKEN = "test-engine-token-0123456789abcdef-0123";

const LANGUAGES = ["en", "es", "fr", "it", "pt"];

/**
 * A stand-in for the translation engine with the same `engine/v1` interface:
 * it "translates" a text by writing the target language before it
 * (`en: hola`), has a route for every pair of its languages unless a test
 * removes one, answers `translation_broken` for a call whose every text has `BROKEN` in it
 * (or, asked to keep broken items, answers them repeated and named in `broken_items`),
 * and can be told to be full, to fail, to answer short or broken, to say the
 * model is not loaded, to refuse, or to hang, for a number of calls.
 */
export class FakeEngine {
    /** Every call received, in order. */
    public readonly calls: FakeCall[] = [];

    /** Pairs without a route, written `source>target`. */
    public readonly missing = new Set<string>();

    /** How many of the next calls answer 429. */
    public busy = 0;

    /** How many of the next calls answer 500. */
    public broken = 0;

    /** How many of the next translations answer one item fewer than they were sent. */
    public short = 0;

    /** How many of the next translations answer their last item blank, counted as broken and named in `broken_items`. */
    public brokenItems = 0;

    /** How many of the next translations answer their last item blank and counted as broken without naming it, as engines older than `broken_items` did. */
    public unnamedBroken = 0;

    /** How many of the next translations answer 409 `model_not_resident`. */
    public notResident = 0;

    /** How many of the next translations are refused with this answer. */
    public refusals = 0;

    /** The answer of a refusal. */
    public refusal: { status: number; code: string; retryable: boolean } = { status: 400, code: "invalid_request", retryable: false };

    /** How many of the next translations answer only after `hangMs`. */
    public hangs = 0;

    /** How long a hanging translation takes to answer. */
    public hangMs = 0;

    /** How many of the next translations send their answer one byte every 100 ms, so that the connection never goes idle. */
    public trickles = 0;

    /** Translations being answered now. */
    public inFlight = 0;

    /** The most translations answered at once since the last reset. */
    public maxInFlight = 0;

    private readonly open = new Set<http.ServerResponse>();

    private server: http.Server | null = null;

    /**
     * What the fake engine writes for a text.
     *
     * @param target - The target language.
     * @param text - The text.
     * @returns The "translation".
     */
    public static translated(target: string, text: string): string {
        return text.trim() ? `${target}: ${text}` : "";
    }

    /**
     * Starts listening.
     */
    public async start(): Promise<void> {
        this.server = http.createServer((request, response) => {
            const chunks: Buffer[] = [];

            this.open.add(response);

            const translation = request.method === "POST" && request.url === "/engine/v1/translate";

            if (translation) {
                this.inFlight += 1;
                this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
            }

            response.on("close", () => {
                this.open.delete(response);

                if (translation) this.inFlight -= 1;
            });

            request.on("data", (chunk: Buffer) => chunks.push(chunk));
            request.on("end", () => {
                const text = Buffer.concat(chunks).toString("utf8");
                const body = text ? JSON.parse(text) as Record<string, unknown> : null;

                this.calls.push({ method: request.method ?? "", path: request.url ?? "", body });
                this.answer(request, body, response);
            });
        });

        await new Promise<void>((resolve) => this.server!.listen(FAKE_ENGINE_PORT, "127.0.0.1", resolve));
    }

    /**
     * Stops listening.
     */
    public async stop(): Promise<void> {
        for (const response of this.open) response.destroy();

        await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
        this.server = null;
    }

    /**
     * Forgets every call and setting.
     */
    public reset(): void {
        this.calls.length = 0;
        this.missing.clear();
        this.busy = 0;
        this.broken = 0;
        this.short = 0;
        this.brokenItems = 0;
        this.unnamedBroken = 0;
        this.notResident = 0;
        this.refusals = 0;
        this.refusal = { status: 400, code: "invalid_request", retryable: false };
        this.hangs = 0;
        this.hangMs = 0;
        this.trickles = 0;
        this.maxInFlight = this.inFlight;
    }

    /**
     * The calls that translated, with their pair and kind.
     *
     * @returns The bodies of the calls to translate.
     */
    public translations(): Record<string, unknown>[] {
        return this.calls.filter((call) => call.path === "/engine/v1/translate").map((call) => call.body ?? {});
    }

    private answer(request: http.IncomingMessage, body: Record<string, unknown> | null, response: http.ServerResponse): void {
        const send = (status: number, payload: unknown, headers: Record<string, string> = {}): void => {
            const data = JSON.stringify(payload);

            response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data), ...headers });
            response.end(data);
        };

        if (request.headers.authorization !== `Bearer ${FAKE_ENGINE_TOKEN}`) return send(401, { code: "unauthorized", message: "A valid engine token is required" });
        if (this.busy > 0 && request.method === "POST") {
            this.busy -= 1;

            return send(429, { code: "engine_full", message: "Every slot is busy", retryable: true }, { "retry-after": "1" });
        }

        if (this.broken > 0 && request.method === "POST") {
            this.broken -= 1;

            return send(500, { code: "engine_error", message: "The engine failed", retryable: true });
        }

        if (request.method === "GET" && request.url === "/engine/v1/capacity") {
            return send(200, { device: "cpu", cores: 8, slots: 2, slots_free: 2, threads_per_slot: 4, batch_size: 2048, memory_budget_bytes: 8 * 1024 ** 3, model: "opus-mt", languages: ["en", "es", "fr", "it", "pt"], models: ["opus-mt-en-es", "opus-mt-es-en"] });
        }

        if (request.method === "GET" && request.url === "/engine/v1/routes") {
            const routes = LANGUAGES.flatMap((source) => LANGUAGES.filter((target) => target !== source && !this.missing.has(`${source}>${target}`)).map((target) => ({ source, target, model: `opus-mt-${source}-${target}`, score: 0.9 })));

            return send(200, { routes, languages: LANGUAGES });
        }

        if (request.method === "POST" && request.url === "/engine/v1/translate") {
            const source = String(body?.source);
            const target = String(body?.target);
            const items = (body?.items ?? []) as { text: string }[];

            if (this.missing.has(`${source}>${target}`) || !LANGUAGES.includes(source) || !LANGUAGES.includes(target)) {
                return send(422, { code: "pair_unsupported", message: `No route from ${source} to ${target}`, retryable: false });
            }

            if (body?.keep_broken === true && items.some((item) => item.text.includes("BROKEN"))) {
                const kept = items.map((item) => item.text.includes("BROKEN") ? "again again again again" : FakeEngine.translated(target, item.text));
                const named = items.flatMap((item, at) => item.text.includes("BROKEN") ? [at] : []);

                return send(200, { items: kept, route: { model: `opus-mt-${source}-${target}`, score: 0.9 }, broken: named.length, broken_items: named });
            }

            if (items.length > 0 && items.every((item) => item.text.includes("BROKEN"))) return send(422, { code: "translation_broken", message: "Every translation came out broken", retryable: false });

            if (this.notResident > 0) {
                this.notResident -= 1;

                return send(409, { code: "model_not_resident", message: "The model of the route is loading", retryable: true }, { "retry-after": "1" });
            }

            if (this.refusals > 0) {
                this.refusals -= 1;

                return send(this.refusal.status, { code: this.refusal.code, message: "The engine refused the call", retryable: this.refusal.retryable });
            }

            const texts = items.map((item) => FakeEngine.translated(target, item.text));
            const route = { model: `opus-mt-${source}-${target}`, score: 0.9 };

            if (this.short > 0) {
                this.short -= 1;

                return send(200, { items: texts.slice(0, -1), route, broken: 0 });
            }

            if (this.brokenItems > 0) {
                this.brokenItems -= 1;

                return send(200, { items: [...texts.slice(0, -1), ""], route, broken: 1, broken_items: [texts.length - 1] });
            }

            if (this.unnamedBroken > 0) {
                this.unnamedBroken -= 1;

                return send(200, { items: [...texts.slice(0, -1), ""], route, broken: 1 });
            }

            if (this.trickles > 0) {
                this.trickles -= 1;

                return this.trickle(response, JSON.stringify({ items: texts, route, broken: 0 }));
            }

            if (this.hangs > 0) {
                this.hangs -= 1;

                setTimeout(() => {
                    if (!response.destroyed) send(200, { items: texts, route, broken: 0 });
                }, this.hangMs);

                return;
            }

            return send(200, { items: texts, route, broken: 0 });
        }

        return send(404, { code: "not_found", message: "No such route" });
    }

    private trickle(response: http.ServerResponse, data: string): void {
        let at = 0;

        response.writeHead(200, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });

        const timer = setInterval(() => {
            if (response.destroyed || at >= data.length) {
                clearInterval(timer);

                if (!response.destroyed) response.end();

                return;
            }

            response.write(data[at]);
            at += 1;
        }, 100);
    }
}
