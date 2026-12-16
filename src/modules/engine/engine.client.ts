import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EngineCallStatus, Prisma } from "@prisma/client";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { PrismaService } from "../../database/prisma.service";
import { EngineError } from "./engine.error";
import { EngineGate } from "./engine-gate";
import type { EngineCapacity, EngineItem, EngineRoute, EngineTranslation, RawAnswer } from "../../types/engine/engine.types";

/**
 * Answers that mean the engine cannot be used now, not that a call failed:
 * a gateway that finds no engine (a restart, a rollout), and a token or a path
 * the engine does not take (a configuration being changed on one side).
 */
const OUTAGE_STATUSES: ReadonlySet<number> = new Set([401, 403, 404, 502, 503, 504]);

/** Network failures that mean nothing answered at the address of the engine, or it stopped answering. */
const OUTAGE_CODES: ReadonlySet<string> = new Set(["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "EPIPE", "ENGINE_DEADLINE"]);

/** How long a job waits before asking again while the engine does not answer. */
export const OUTAGE_RETRY_MS = 5000;

/**
 * The client of the translation engine (`engine/v1`). Every answer that is not
 * a success becomes an {@link EngineError} that says what the job should do.
 *
 * Translations go through an {@link EngineGate} as wide as the slots the
 * engine says it has, read from `/engine/v1/capacity` every
 * `ENGINE_CAPACITY_REFRESH_MS`; in a worker, divided by
 * `ENGINE_WORKER_REPLICAS`, so that the worker replicas together never send
 * more blocks than the engine has slots. They wait here for a free slot instead
 * of being refused. The API is not counted: its calls are urgent (an immediate
 * translation someone waits for), go ahead of the waiting ones, wait at most
 * `ENGINE_URGENT_WAIT_MS` for a slot of their process and ask the engine with
 * `X-Engine-Priority: urgent`, which gives them its next free slot ahead of
 * every block.
 *
 * Every call has a deadline of `ENGINE_TIMEOUT_MS` from the moment it is sent
 * to the end of its answer, not only between two packets: an engine that
 * hangs is an engine that does not answer.
 *
 * Each translation the service means to make has one row in
 * `operations.engine_call`, named by its key. The row is written `started`
 * before each attempt, counting it, and the attempt writes its outcome only on
 * a row still `started`: `completed`, or `retrying` when it will be asked again
 * (`failed` for an immediate translation, which never is). A request that
 * closes turns its open rows `failed`, so a late attempt changes nothing.
 *
 * It uses `node:http` rather than `fetch` because a large block can take
 * longer than the five minutes `fetch` waits for the headers.
 */
@Injectable()
export class EngineClient {
    private readonly logger = new Logger(EngineClient.name);

    private readonly base: URL;

    private readonly token: string;

    private readonly timeoutMs: number;

    private readonly busyRetryMs: number;

    private readonly capacityRefreshMs: number;

    private readonly sharers: number;

    private readonly urgentWaitMs: number;

    private readonly gate = new EngineGate(1);

    private engineSlots = 1;

    private capacityReadAt = 0;

    private capacityReading: Promise<void> | null = null;

    private outageSince: number | null = null;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        this.base = new URL(config.getOrThrow<string>("ENGINE_URL"));
        this.timeoutMs = config.getOrThrow<number>("ENGINE_TIMEOUT_MS");
        this.busyRetryMs = config.getOrThrow<number>("ENGINE_BUSY_RETRY_MS");
        this.capacityRefreshMs = config.getOrThrow<number>("ENGINE_CAPACITY_REFRESH_MS");
        this.sharers = process.env.RUNTIME_NAME === "api" ? 1 : Math.max(1, Number(config.get<number>("ENGINE_WORKER_REPLICAS") ?? 1));
        this.urgentWaitMs = config.getOrThrow<number>("ENGINE_URGENT_WAIT_MS");

        const file = config.get<string>("ENGINE_TOKEN_FILE");

        this.token = (file ? readFileSync(file, "utf8") : config.get<string>("ENGINE_TOKEN") ?? "").trim();

        if (this.token.length < 32) throw new Error("ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters");
    }

    /**
     * Asks the engine to translate items from one language into another.
     *
     * @param source - The language of the items.
     * @param target - The language to write.
     * @param kind - `segments` keeps the times of timed segments; `texts` translates each text on its own.
     * @param items - The items.
     * @param callKey - The key of the call in `engine_call`: {@link EngineCallKeys}.
     * @param urgent - Someone waits for it through the API: it goes ahead of everything else, and waits at most `ENGINE_URGENT_WAIT_MS` for a slot.
     * @param keepBroken - Keep what the model wrote for an item that came out broken, instead of leaving it empty, and never fail the call for broken items.
     * @returns One translated text per item, the route used and how many came out broken.
     */
    public async translate(source: string, target: string, kind: "texts" | "segments", items: readonly EngineItem[], callKey: string, urgent = false, keepBroken = false): Promise<EngineTranslation> {
        await this.refreshCapacity();

        return await this.gate.run(
            async () => await this.call<EngineTranslation>("translate", "POST", "/engine/v1/translate", { source, target, kind, items, ...(keepBroken ? { keep_broken: true } : {}) }, callKey, urgent),
            urgent,
            urgent ? this.urgentWaitMs : undefined,
        );
    }

    /**
     * How many calls this process sends to the engine at once: the slots the
     * engine last said it has, in a worker divided by `ENGINE_WORKER_REPLICAS`; reads them again in the
     * background when the last reading is older than
     * `ENGINE_CAPACITY_REFRESH_MS`. One until the engine has answered.
     *
     * @returns The slots this process may use.
     */
    public get slots(): number {
        void this.refreshCapacity();

        return this.gate.limit;
    }

    /**
     * Every slot the engine said it has, whichever process uses them; one
     * until the engine has answered.
     *
     * @returns The slots of the engine.
     */
    public get totalSlots(): number {
        return this.engineSlots;
    }

    /**
     * Reads every pair the engine translates, with its model and score.
     *
     * @returns The routes and the languages.
     */
    public async routes(): Promise<{ routes: EngineRoute[]; languages: string[] }> {
        return await this.call<{ routes: EngineRoute[]; languages: string[] }>("routes", "GET", "/engine/v1/routes", undefined, null);
    }

    /**
     * Reads the capacity of the engine and its models, and sizes the gate of
     * this process.
     *
     * @returns The capacity.
     */
    public async capacity(): Promise<EngineCapacity> {
        const capacity = await this.call<EngineCapacity>("capacity", "GET", "/engine/v1/capacity", undefined, null);
        const share = Math.max(1, Math.floor(capacity.slots / this.sharers));

        this.capacityReadAt = Date.now();

        if (capacity.slots > 0) this.engineSlots = capacity.slots;

        if (capacity.slots > 0 && share !== this.gate.limit) {
            const uneven = EngineClient.unevenShare(capacity.slots, this.sharers);

            this.logger.log(`The engine has ${capacity.slots} slots (${capacity.threads_per_slot} threads each) shared by ${this.sharers} worker replicas; this process sends ${share} at a time`);

            if (uneven) this.logger.warn(uneven);

            this.gate.resize(share);
        }

        return capacity;
    }

    /**
     * What goes wrong when the slots of the engine do not divide evenly among
     * the worker replicas: each worker sends `floor(slots / replicas)` calls
     * at a time (at least one), so the rest of the slots stay idle while work
     * waits, or, with more replicas than slots, the extra calls are refused
     * with `429` and come back later.
     *
     * @param slots - The slots of the engine.
     * @param sharers - The worker replicas, `ENGINE_WORKER_REPLICAS`.
     * @returns A warning for the log, or null when the slots divide evenly.
     */
    public static unevenShare(slots: number, sharers: number): string | null {
        if (slots <= 0 || slots % sharers === 0) return null;

        const share = Math.max(1, Math.floor(slots / sharers));
        const sent = share * sharers;

        if (sent < slots) return `${slots - sent} of the ${slots} slots of the engine stay idle while blocks wait: ${sharers} worker replicas send ${share} each; make ENGINE_SLOTS a multiple of ENGINE_WORKER_REPLICAS`;

        return `The ${sharers} worker replicas send ${sent} calls at once to an engine of ${slots} slots; the ${sent - slots} beyond the slots are refused with 429 and come back later; run at most ${slots} worker replicas`;
    }

    private async refreshCapacity(): Promise<void> {
        if (Date.now() - this.capacityReadAt < this.capacityRefreshMs) return;

        this.capacityReading ??= this.capacity()
            .then(() => undefined)
            .catch((error: unknown) => {
                this.capacityReadAt = Date.now();
                this.logger.warn(`Could not read the capacity of the engine; translations are sent ${this.gate.limit} at a time: ${error instanceof Error ? error.message : String(error)}`);
            })
            .finally(() => {
                this.capacityReading = null;
            });

        await this.capacityReading;
    }

    private noteOutage(error: EngineError): void {
        if (this.outageSince !== null) return;

        this.outageSince = Date.now();
        this.logger.warn(`The engine cannot be used (${error.code}: ${error.message}); the jobs wait for it without spending attempts`);
    }

    private answered(): void {
        if (this.outageSince === null) return;

        this.logger.log(`The engine answers again after ${Math.round((Date.now() - this.outageSince) / 1000)} s`);
        this.outageSince = null;
    }

    private static isNetworkFailure(caught: unknown): boolean {
        const code = (caught as { code?: unknown } | null)?.code;

        return (typeof code === "string" && OUTAGE_CODES.has(code)) || (caught instanceof Error && caught.message === "socket hang up");
    }

    private async call<T>(operation: string, method: string, path: string, body: unknown, key: string | null, urgent = false): Promise<T> {
        const started = Date.now();

        if (key) await this.start(key, operation, path);

        try {
            const answer = await this.send(method, path, body, urgent);

            if (answer.status >= 200 && answer.status < 300) {
                this.answered();

                if (key) await this.finish(key, EngineCallStatus.completed, started, { status: answer.status });

                return answer.body as T;
            }

            throw this.errorOf(answer);
        } catch (caught) {
            const error = caught instanceof EngineError
                ? caught
                : new EngineError("unavailable", EngineClient.isNetworkFailure(caught) ? "engine_unavailable" : "engine_error", caught instanceof Error ? caught.message : String(caught), true, OUTAGE_RETRY_MS, EngineClient.isNetworkFailure(caught));

            if (error.outage) this.noteOutage(error);
            else this.answered();

            if (error.kind === "busy") this.capacityReadAt = 0;

            if (key) await this.finish(key, key.startsWith("immediate:") ? EngineCallStatus.failed : EngineCallStatus.retrying, started, { code: error.code, kind: error.kind, message: error.message.slice(0, 300) });

            throw error;
        }
    }

    private errorOf(answer: RawAnswer): EngineError {
        const body = (answer.body ?? {}) as { code?: string; message?: string; retryable?: boolean };
        const code = body.code ?? `engine_${answer.status}`;
        const message = body.message ?? `The engine answered ${answer.status}`;

        if (answer.status === 429 || (answer.status === 409 && code === "model_not_resident")) {
            const seconds = Number(answer.retryAfter);

            return new EngineError("busy", code, message, true, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : this.busyRetryMs);
        }

        if (OUTAGE_STATUSES.has(answer.status)) return new EngineError("unavailable", answer.status >= 500 ? "engine_unavailable" : code, message, true, OUTAGE_RETRY_MS, true);
        if (answer.status >= 400 && answer.status < 500) return new EngineError("rejected", code, message, body.retryable === true);

        return new EngineError("unavailable", code, message, true);
    }

    private send(method: string, path: string, body: unknown, urgent: boolean): Promise<RawAnswer> {
        const url = new URL(path, this.base);
        const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
        const transport = url.protocol === "https:" ? https : http;
        const overdue = (): Error => Object.assign(new Error(`The engine did not answer within ${this.timeoutMs} ms`), { code: "ENGINE_DEADLINE" });

        return new Promise<RawAnswer>((resolve, reject) => {
            let deadline: NodeJS.Timeout | null = null;
            const settle = <A>(done: (value: A) => void) => (value: A): void => {
                if (deadline) clearTimeout(deadline);

                deadline = null;
                done(value);
            };
            const succeed = settle(resolve);
            const fail = settle(reject);
            const request = transport.request(url, {
                method,
                headers: {
                    authorization: `Bearer ${this.token}`,
                    accept: "application/json",
                    ...(urgent ? { "x-engine-priority": "urgent" } : {}),
                    ...(payload ? { "content-type": "application/json", "content-length": String(payload.length) } : {}),
                },
                timeout: this.timeoutMs,
            }, (response) => {
                const chunks: Buffer[] = [];

                response.on("data", (chunk: Buffer) => chunks.push(chunk));
                response.on("end", () => {
                    const retryAfter = response.headers["retry-after"];

                    succeed({ status: response.statusCode ?? 0, body: EngineClient.parse(Buffer.concat(chunks).toString("utf8")), retryAfter: Array.isArray(retryAfter) ? retryAfter[0] : retryAfter });
                });
                response.on("error", fail);
                response.on("aborted", () => fail(overdue()));
            });

            deadline = setTimeout(() => request.destroy(overdue()), this.timeoutMs);
            request.on("timeout", () => request.destroy(overdue()));
            request.on("error", fail);
            request.end(payload);
        });
    }

    private static parse(text: string): unknown {
        if (text.length === 0) return null;

        try {
            return JSON.parse(text) as unknown;
        } catch {
            return { message: text.slice(0, 200) };
        }
    }

    /**
     * Writes that an attempt starts, before it is sent: the row of the call is
     * created at the first attempt, and later attempts count on it. A row
     * already `completed` or `failed` (its request closed) is left as it is.
     *
     * Raw SQL because the row is created or counted in one statement only
     * when its status allows it, which an upsert of Prisma cannot condition.
     *
     * @param key - The key of the call.
     * @param operation - `translate`.
     * @param path - The path asked for.
     */
    private async start(key: string, operation: string, path: string): Promise<void> {
        const details = JSON.stringify({ request: { path } });

        try {
            await this.prisma.$executeRaw(Prisma.sql`
                INSERT INTO "operations"."engine_call" ("call_key", "operation", "status", "attempts", "details", "created_at", "updated_at")
                VALUES (${key}, ${operation}, 'started'::"operations"."EngineCallStatus", 1, ${details}::jsonb, now(), now())
                ON CONFLICT ("call_key") DO UPDATE
                SET "status" = 'started'::"operations"."EngineCallStatus",
                    "attempts" = "engine_call"."attempts" + 1,
                    "details" = EXCLUDED."details",
                    "updated_at" = now()
                WHERE "engine_call"."status" IN ('started'::"operations"."EngineCallStatus", 'retrying'::"operations"."EngineCallStatus")`);
        } catch (error) {
            this.logger.warn(`Could not write the call to the engine: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * Writes the outcome of an attempt on the row of its call, only while the
     * row is `started`: a call its request closed meanwhile stays `failed`.
     * Awaited, so that the job that closes a call always finds its row.
     *
     * @param key - The key of the call.
     * @param status - `completed`, `retrying` or, for an immediate translation, `failed`.
     * @param started - When the attempt started.
     * @param result - What came back.
     */
    private async finish(key: string, status: EngineCallStatus, started: number, result: Prisma.InputJsonObject): Promise<void> {
        try {
            await this.prisma.engineCall.updateMany({
                where: { callKey: key, status: EngineCallStatus.started },
                data: { status, details: { request: { path: "/engine/v1/translate" }, result, durationMs: Date.now() - started } },
            });
        } catch (error) {
            this.logger.warn(`Could not write the call to the engine: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
