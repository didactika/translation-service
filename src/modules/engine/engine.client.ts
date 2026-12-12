import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JobWebServiceStatus, type Prisma } from "@prisma/client";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { PrismaService } from "../../database/prisma.service";
import { EngineError } from "./engine.error";

/** An item sent to the engine: a text, or a timed segment. */
export type EngineItem = { readonly text: string } | { readonly start_ms: number; readonly end_ms: number; readonly text: string };

/** What the engine answers for a translation. */
export interface EngineTranslation {
    /** One translated text per item, in order. */
    readonly items: string[];
    /** The route the engine used. */
    readonly route: { model: string; score: number | null };
    /** How many items came out broken and were left empty or as they were. */
    readonly broken: number;
}

/** A pair the engine translates. */
export interface EngineRoute {
    readonly source: string;
    readonly target: string;
    readonly model: string;
    readonly score: number | null;
}

/** What the engine says of its capacity. */
export interface EngineCapacity {
    readonly device: string;
    readonly slots: number;
    readonly slots_free: number;
    readonly threads_per_slot: number;
    readonly batch_size: number;
    readonly memory_budget_bytes: number;
    readonly models: string[];
}

interface RawAnswer {
    readonly status: number;
    readonly body: unknown;
    readonly retryAfter: string | undefined;
}

/**
 * The client of the translation engine (`engine/v1`). Every call is written
 * to `operations.webservice_log` with its duration and result, and every
 * answer that is not a success becomes an {@link EngineError} that says what
 * the job should do.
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

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        this.base = new URL(config.getOrThrow<string>("ENGINE_URL"));
        this.timeoutMs = config.getOrThrow<number>("ENGINE_TIMEOUT_MS");
        this.busyRetryMs = config.getOrThrow<number>("ENGINE_BUSY_RETRY_MS");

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
     * @returns One translated text per item, the route used and how many came out broken.
     */
    public async translate(source: string, target: string, kind: "texts" | "segments", items: readonly EngineItem[]): Promise<EngineTranslation> {
        return await this.call<EngineTranslation>("translate", "POST", "/engine/v1/translate", { source, target, kind, items });
    }

    /**
     * Reads every pair the engine translates, with its model and score.
     *
     * @returns The routes and the languages.
     */
    public async routes(): Promise<{ routes: EngineRoute[]; languages: string[] }> {
        return await this.call<{ routes: EngineRoute[]; languages: string[] }>("routes", "GET", "/engine/v1/routes");
    }

    /**
     * Reads the capacity of the engine and its models.
     *
     * @returns The capacity.
     */
    public async capacity(): Promise<EngineCapacity> {
        return await this.call<EngineCapacity>("capacity", "GET", "/engine/v1/capacity");
    }

    private async call<T>(operation: string, method: string, path: string, body?: unknown): Promise<T> {
        const started = Date.now();

        try {
            const answer = await this.send(method, path, body);

            if (answer.status >= 200 && answer.status < 300) {
                this.log(operation, path, JobWebServiceStatus.completed, started, { status: answer.status });

                return answer.body as T;
            }

            throw this.errorOf(answer);
        } catch (caught) {
            const error = caught instanceof EngineError
                ? caught
                : new EngineError("unavailable", "engine_unavailable", caught instanceof Error ? caught.message : String(caught), true);

            this.log(operation, path, JobWebServiceStatus.failed, started, { code: error.code, kind: error.kind });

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

        if (answer.status >= 400 && answer.status < 500) return new EngineError("rejected", code, message, body.retryable === true);

        return new EngineError("unavailable", code, message, true);
    }

    private send(method: string, path: string, body?: unknown): Promise<RawAnswer> {
        const url = new URL(path, this.base);
        const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
        const transport = url.protocol === "https:" ? https : http;

        return new Promise<RawAnswer>((resolve, reject) => {
            const request = transport.request(url, {
                method,
                headers: {
                    authorization: `Bearer ${this.token}`,
                    accept: "application/json",
                    ...(payload ? { "content-type": "application/json", "content-length": String(payload.length) } : {}),
                },
                timeout: this.timeoutMs,
            }, (response) => {
                const chunks: Buffer[] = [];

                response.on("data", (chunk: Buffer) => chunks.push(chunk));
                response.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    const parsed = EngineClient.parse(text);

                    const retryAfter = response.headers["retry-after"];

                    resolve({ status: response.statusCode ?? 0, body: parsed, retryAfter: Array.isArray(retryAfter) ? retryAfter[0] : retryAfter });
                });
                response.on("error", reject);
            });

            request.on("timeout", () => request.destroy(new Error(`The engine did not answer within ${this.timeoutMs} ms`)));
            request.on("error", reject);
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

    private log(operation: string, path: string, status: JobWebServiceStatus, started: number, result: Prisma.InputJsonObject): void {
        this.prisma.webserviceLog.create({
            data: {
                webserviceName: `engine.${operation}`,
                status,
                details: { request: { path }, result, durationMs: Date.now() - started },
            },
        }).catch((error: unknown) => this.logger.warn(`Could not write the call to the engine: ${error instanceof Error ? error.message : String(error)}`));
    }
}
