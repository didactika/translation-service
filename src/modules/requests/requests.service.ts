import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, ProcessType, RequestSource, RequestStatus, TargetStatus, type Request, type Result } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { ProblemError } from "../../shared/http/problem.error";
import CursorUtils from "../../shared/utils/cursor.utils";
import StorableTextUtils from "../../shared/utils/storable-text.utils";
import SubtitleFormats from "../assembly/subtitle-formats";
import ContentUnitsBuilder from "../content/content-units";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import QueuePriority from "./queue-priority";
import { RequestLedger } from "./request-ledger";
import RequestViews from "./request.views";
import { TranslationListCursorSchema } from "./request.schemas";
import type { CheckedOrderIntakeDetails } from "../../types/orders/order-intake.types";
import type { FirstStep, NewRequestColumns } from "../../types/requests/requests.types";
import type { CancelTranslationOrder, RenderedResult, Requester, ResultQuery, Submission, TranslateContentOrder, TranslationBody, TranslationListQuery, TranslationView } from "../../types/requests/requests.types";
import type { PageSlice } from "../../types/http/hal.types";
import type { FailureBody } from "../../types/events/event.types";
import type { Content, SegmentItem } from "../../types/translation/translation.types";

/** The requester of every order that arrives through the bus. */
export const ORDER_REQUESTER: Requester = { subject: "order", source: RequestSource.order, seesAll: true };

const DOCUMENT_TYPES: Readonly<Record<string, string>> = { plain: "text/plain; charset=utf-8", markdown: "text/markdown; charset=utf-8", html: "text/html; charset=utf-8" };

/**
 * Asks for, cancels and reads translations. The API and the subscriber both go
 * through here, so that the same request gives the same result whichever way
 * it arrives. A repeated `request.uuid` creates no new work.
 */
@Injectable()
export class RequestsService {
    private readonly limits: { units: number; characters: number; targets: number; unitCharacters: number };

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {
        this.limits = {
            units: config.getOrThrow<number>("MAX_UNITS"),
            characters: config.getOrThrow<number>("MAX_CHARACTERS"),
            targets: config.getOrThrow<number>("MAX_TARGETS"),
            unitCharacters: config.getOrThrow<number>("UNIT_MAX_CHARACTERS"),
        };
    }

    /**
     * Asks for a translation through the API. Content over the limits, or
     * content that cannot be stored or taken apart, is refused at once, with
     * nothing stored.
     *
     * @param requester - Who asks.
     * @param body - The request.
     * @returns The request and whether it is new.
     */
    public async submit(requester: Requester, body: TranslationBody): Promise<Submission> {
        const problem = this.check(body);

        if (problem) throw ProblemError.unprocessable(problem.reason_code, problem.message);

        return await this.store(requester, body.request.uuid ?? randomUUID(), body);
    }

    /**
     * Takes the order `translate_content`. Content over the limits, or that
     * cannot be stored or taken apart, fails the request at once and publishes
     * `translation_failed`, because whoever sent the order waits for an event.
     *
     * @param order - The order.
     * @param problem - What the subscriber already found wrong with it, if anything.
     * @returns The request and whether it is new.
     */
    public async submitOrder(order: TranslateContentOrder, problem: FailureBody | null = this.check(order)): Promise<Submission> {
        if (!problem) return await this.store(ORDER_REQUESTER, order.request.uuid, order);

        return await this.refuseOrder(order, problem);
    }

    /**
     * Gives up on an order the worker could not apply after every attempt: a
     * `translate_content` becomes a failed request with `translation_failed`,
     * so that whoever sent it is told; a `cancel_translation` changes nothing.
     *
     * @param details - The order as the subscriber recorded it.
     * @param failure - Why it is given up on.
     */
    public async failOrder(details: CheckedOrderIntakeDetails, failure: FailureBody): Promise<void> {
        if (details.name !== "translate_content") return;

        await this.refuseOrder(details.order as unknown as TranslateContentOrder, failure);
    }

    /**
     * Cancels a translation through the API. A translation that has already
     * ended stays as it is, results included. Only the requester that asked
     * for it may cancel it: reading every request (`translations:read_all`)
     * does not allow canceling those of others, which answer 404.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @returns The request after the cancellation.
     */
    public async cancel(requester: Requester, uuid: string): Promise<TranslationView> {
        await this.visible({ ...requester, seesAll: false }, uuid);
        await this.ledger.cancel(uuid);

        return await this.view(await this.visible(requester, uuid));
    }

    /**
     * Takes the order `cancel_translation`. A cancellation that arrives before its
     * request leaves a canceled request behind, so that the request, when it
     * arrives, creates no work: the orders may come in any order.
     *
     * @param order - The order.
     */
    public async cancelOrder(order: CancelTranslationOrder): Promise<void> {
        await runTransaction(async () => {
            const existing = await activeClient().request.findUnique({ where: { uuid: order.request.uuid } });

            if (existing) {
                await this.ledger.cancel(existing.uuid);

                return;
            }

            const created = await this.insert({
                uuid: order.request.uuid,
                reference: null,
                priority: "normal",
                source: RequestSource.order,
                owner: ORDER_REQUESTER.subject,
                sourceLanguage: "und",
                kind: "texts",
                content: null,
                unitCount: 0,
                characters: 0,
            }, RequestStatus.CANCELED, { status: "canceled", reason: "canceled before it arrived" }, null);

            if (created) {
                await this.outbox.record([{ name: "translation_canceled", body: { request: RequestLedger.referenceOf(created) } }]);
            } else {
                await this.ledger.cancel(order.request.uuid);
            }
        });
    }

    /**
     * Reads a request with the state of each target language.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @returns The request.
     */
    public async get(requester: Requester, uuid: string): Promise<TranslationView> {
        return await this.view(await this.visible(requester, uuid));
    }

    /**
     * Lists the requests the requester may see, newest first, one page by
     * number or, with a cursor, the page after the one the cursor ends. Read
     * by cursor, the list is read by key and nothing is counted, so that each
     * page costs the same however long the list is.
     *
     * @param requester - Who asks.
     * @param query - Filters and page.
     * @returns One page, the size of the whole list when read by page, and, by cursor, the cursor of the next page.
     * @throws ProblemError 400 when both `page` and `cursor` are given, or the cursor is not one of this service.
     */
    public async list(requester: Requester, query: TranslationListQuery): Promise<PageSlice<TranslationView>> {
        if (query.page !== undefined && query.cursor !== undefined) throw ProblemError.invalid("Send page or cursor, not both.");

        const where: Prisma.RequestWhereInput = {
            ...(requester.seesAll ? {} : { owner: requester.subject }),
            ...(query.status ? { status: query.status.toUpperCase() as RequestStatus } : {}),
            ...(query.reference !== undefined ? { reference: query.reference } : {}),
        };
        const cursorMode = query.cursor !== undefined;
        const after = query.cursor ? CursorUtils.decode(query.cursor, TranslationListCursorSchema) : null;
        const page = query.page ?? 1;
        const read = this.prisma.request.findMany({
            where: after ? { AND: [where, { OR: [{ createdAt: { lt: new Date(after.created_at) } }, { createdAt: new Date(after.created_at), uuid: { lt: after.uuid } }] }] } : where,
            include: { targets: { orderBy: { language: "asc" } } },
            orderBy: [{ createdAt: "desc" }, { uuid: "desc" }],
            ...(cursorMode ? {} : { skip: (page - 1) * query.limit }),
            take: query.limit + 1,
        });
        const [total, rows] = cursorMode ? [null, await read] : await Promise.all([this.prisma.request.count({ where }), read]);
        const items = rows.slice(0, query.limit);
        const last = items.at(-1);

        return {
            data: items.map((row) => RequestViews.translation(row, row.targets)),
            total,
            page: cursorMode ? 1 : page,
            limit: query.limit,
            cursorMode,
            nextCursor: cursorMode && rows.length > query.limit && last ? CursorUtils.encode({ created_at: last.createdAt.toISOString(), uuid: last.uuid }) : null,
        };
    }

    /**
     * Reads the result of one target language.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @param language - The target language.
     * @param query - The format.
     * @returns The result in the format asked for.
     */
    public async result(requester: Requester, uuid: string, language: string, query: ResultQuery): Promise<RenderedResult> {
        const request = await this.visible(requester, uuid);
        const target = await this.prisma.target.findUnique({ where: { requestUuid_language: { requestUuid: uuid, language } } });

        if (!target) throw ProblemError.notFound("Target language");
        if (request.status === RequestStatus.CANCELED || target.status === TargetStatus.CANCELED) {
            throw new ProblemError(410, "result_canceled", "The translation was canceled before it ended; its results were deleted.");
        }

        if (target.status === TargetStatus.FAILED) {
            throw new ProblemError(410, "result_failed", `The translation into ${language} failed; it has no result. Its failure says why.`);
        }

        if (target.status !== TargetStatus.DONE) {
            throw ProblemError.conflict("result_not_ready", `The translation into ${language} is ${target.status.toLowerCase()}; a result exists only once it is done.`);
        }

        const result = await this.liveResult(uuid, language);

        if (!result) throw new ProblemError(410, "result_expired", "The result has passed its retention and was deleted.");

        const content = result.content as unknown as Content;

        if (query.format === "json") return { contentType: "application/json", body: RequestViews.result(request, target, result) };
        if (content.type === "document") {
            if (query.format !== "text") throw ProblemError.unprocessable("format_unsupported", "A document is given in JSON or as text, in its own format.");

            return { contentType: DOCUMENT_TYPES[content.format] ?? "text/plain; charset=utf-8", body: content.text };
        }

        if (content.type === "texts") {
            if (query.format !== "text") throw ProblemError.unprocessable("format_unsupported", "Loose texts are given in JSON or as text, one per line.");

            return { contentType: "text/plain; charset=utf-8", body: `${content.items.map((item) => item.text).join("\n")}\n` };
        }

        const segments = content.items as SegmentItem[];

        if (query.format === "vtt") return { contentType: "text/vtt; charset=utf-8", body: SubtitleFormats.vtt(segments) };
        if (query.format === "srt") return { contentType: "application/x-subrip; charset=utf-8", body: SubtitleFormats.srt(segments) };

        return { contentType: "text/plain; charset=utf-8", body: SubtitleFormats.text(segments) };
    }

    /**
     * What is wrong with a request before anything of it is stored: text the
     * database cannot hold, content that cannot be taken apart, or content
     * over the limits.
     *
     * @param body - The request.
     * @returns The failure, or null when it can be taken.
     */
    private check(body: Pick<TranslationBody, "request" | "content" | "target_languages" | "source_language">): FailureBody | null {
        const invalid = (message: string): FailureBody => ({ reason_code: "content_invalid", message, retryable: false, attempts: 0 });

        if (!StorableTextUtils.isStorable(body.content) || !StorableTextUtils.isStorable(body.request.reference ?? "")) {
            return invalid("The content holds a character that cannot be stored: NUL (U+0000) or half of a surrogate pair.");
        }

        let units: ReturnType<typeof ContentUnitsBuilder.of>["units"];

        try {
            units = ContentUnitsBuilder.of(body.content as Content, body.source_language).units;
        } catch (error) {
            return invalid(`The content cannot be taken apart: ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`);
        }

        const characters = units.reduce((sum, unit) => sum + unit.text.length, 0);
        const refuse = (message: string): FailureBody => ({ reason_code: "content_too_large", message, retryable: false, attempts: 0 });

        if (body.target_languages.length > this.limits.targets) return refuse(`At most ${this.limits.targets} target languages.`);
        if (units.length > this.limits.units) return refuse(`The content has ${units.length} pieces to translate; at most ${this.limits.units}.`);
        if (characters > this.limits.characters) return refuse(`The content has ${characters} characters to translate; at most ${this.limits.characters}.`);
        if (units.some((unit) => unit.text.length > this.limits.unitCharacters)) return refuse(`A piece of the content is longer than ${this.limits.unitCharacters} characters.`);

        return null;
    }

    /**
     * Stores a new request with its targets and queues its plan. The row is
     * inserted with `ON CONFLICT DO NOTHING`, so that a `request.uuid` taken
     * meanwhile by another transaction (another replica, or another order of
     * the same batch) is answered as a repetition instead of aborting the
     * transaction it runs in.
     *
     * @param requester - Who asks.
     * @param uuid - The `request.uuid`.
     * @param body - The request.
     * @returns The request and whether it is new.
     */
    private async store(requester: Requester, uuid: string, body: Pick<TranslationBody, "request" | "content" | "source_language" | "target_languages">): Promise<Submission> {
        return await runTransaction(async () => {
            const request = await this.insert(this.columnsOf(requester, uuid, body), RequestStatus.QUEUED, { status: "queued" }, null);

            if (!request) return this.repeated(requester, await activeClient().request.findUniqueOrThrow({ where: { uuid } }));

            await activeClient().target.createMany({ data: body.target_languages.map((language) => ({ requestUuid: uuid, language })) });
            await this.queue.enqueue(ProcessType.TRANSLATION_PLAN, { requestUuid: uuid }, { priority: QueuePriority.of(request) });

            return { request, created: true };
        });
    }

    /**
     * Stores an order that cannot be translated as a failed request and
     * publishes `translation_failed`; an order whose `request.uuid` already
     * exists changes nothing.
     *
     * @param order - The order.
     * @param failure - Why it cannot be translated.
     * @returns The request and whether it is new.
     */
    private async refuseOrder(order: TranslateContentOrder, failure: FailureBody): Promise<Submission> {
        return await runTransaction(async () => {
            const request = await this.insert(this.summaryOf(ORDER_REQUESTER, order.request.uuid, order), RequestStatus.FAILED, { status: "failed", reason: failure.reason_code }, failure);

            if (!request) return { request: await activeClient().request.findUniqueOrThrow({ where: { uuid: order.request.uuid } }), created: false };

            await this.outbox.record([{ name: "translation_failed", body: { request: RequestLedger.referenceOf(request), failure } }]);

            return { request, created: true };
        });
    }

    /**
     * Answers a `request.uuid` that already exists. Through the API it is a
     * repetition only for the requester that used it first: seeing the
     * requests of everyone (`translations:read_all`) does not make the
     * request of another one this request, whose content may be another.
     * An order answers to every order, whoever sent it.
     *
     * @param requester - Who asks.
     * @param existing - The request that already has the uuid.
     * @returns The request, not new.
     * @throws ProblemError 409 when another requester used the uuid.
     */
    private repeated(requester: Requester, existing: Request): Submission {
        if (requester.source === RequestSource.api && existing.owner !== requester.subject) {
            throw ProblemError.conflict("request_uuid_taken", "Another requester already used this request.uuid.");
        }

        return { request: existing, created: false };
    }

    /**
     * Inserts a request unless its `request.uuid` exists, with its first step
     * of history, `created_at` and, for a request born ended, `finished_at`,
     * all stamped by the clock of the database in the same statement.
     *
     * Raw SQL because "now" is the clock of the database and Prisma stamps with
     * the clock of this host; `ON CONFLICT DO NOTHING` answers a uuid taken
     * meanwhile by another transaction without aborting this one.
     *
     * @param columns - The request.
     * @param status - Its first status.
     * @param step - Its first step of history, without its instant.
     * @param failure - Why it failed, for a request born failed.
     * @returns The request, or null when its uuid already existed.
     */
    private async insert(columns: NewRequestColumns, status: RequestStatus, step: FirstStep, failure: FailureBody | null): Promise<Request | null> {
        const ended = status !== RequestStatus.QUEUED;
        const inserted = await activeClient().$executeRaw(Prisma.sql`
            INSERT INTO "translation"."request" ("uuid", "reference", "priority", "source", "owner", "source_language", "kind", "content", "unit_count", "characters", "status", "history", "failure", "finished_at", "created_at", "updated_at")
            VALUES (
                ${columns.uuid}::uuid, ${columns.reference}, ${columns.priority}::"translation"."RequestPriority", ${columns.source}::"translation"."RequestSource",
                ${columns.owner}, ${columns.sourceLanguage}, ${columns.kind}::"translation"."ContentKind",
                ${columns.content === null ? null : JSON.stringify(columns.content)}::jsonb, ${columns.unitCount}, ${columns.characters},
                ${status}::"translation"."RequestStatus",
                jsonb_build_array(${JSON.stringify(step)}::jsonb || jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                ${failure === null ? null : JSON.stringify(failure)}::jsonb,
                CASE WHEN ${ended} THEN now() END, now(), now()
            )
            ON CONFLICT ("uuid") DO NOTHING`);

        if (inserted === 0) return null;

        return await activeClient().request.findUniqueOrThrow({ where: { uuid: columns.uuid } });
    }

    private columnsOf(requester: Requester, uuid: string, body: Pick<TranslationBody, "request" | "content" | "source_language">): NewRequestColumns {
        const units = ContentUnitsBuilder.of(body.content as Content, body.source_language).units;

        return {
            uuid,
            reference: body.request.reference ?? null,
            priority: body.request.priority,
            source: requester.source,
            owner: requester.subject,
            sourceLanguage: body.source_language,
            kind: body.content.type,
            content: body.content,
            unitCount: units.length,
            characters: units.reduce((sum, unit) => sum + unit.text.length, 0),
        };
    }

    /**
     * The columns of a request that cannot be translated: what it was, without
     * its content, which may not even be storable.
     *
     * @param requester - Who asks.
     * @param uuid - The `request.uuid`.
     * @param body - The request.
     * @returns The columns.
     */
    private summaryOf(requester: Requester, uuid: string, body: Pick<TranslationBody, "request" | "content" | "source_language">): NewRequestColumns {
        const reference = body.request.reference ?? null;

        return {
            uuid,
            reference: reference === null ? null : StorableTextUtils.sanitize(reference),
            priority: body.request.priority,
            source: requester.source,
            owner: requester.subject,
            sourceLanguage: body.source_language,
            kind: body.content.type,
            content: null,
            unitCount: 0,
            characters: 0,
        };
    }

    /**
     * The result of a target language while it is within its retention. A
     * result past its `expires_at` is gone for the requester at once, even
     * while it waits for the retention job to delete it.
     *
     * Raw SQL because "now" is the clock of the database, the one the
     * retention job deletes by, and Prisma compares with the clock of this host.
     *
     * @param uuid - The request.
     * @param language - The target language.
     * @returns The result, or null when there is none or it has expired.
     */
    private async liveResult(uuid: string, language: string): Promise<Result | null> {
        const [live] = await this.prisma.$queryRaw<{ live: boolean }[]>(Prisma.sql`
            SELECT "expires_at" > now() AS "live" FROM "translation"."result" WHERE "request_uuid" = ${uuid}::uuid AND "language" = ${language}`);

        if (!live?.live) return null;

        return await this.prisma.result.findUnique({ where: { requestUuid_language: { requestUuid: uuid, language } } });
    }

    private async visible(requester: Requester, uuid: string): Promise<Request> {
        const request = await this.prisma.request.findUnique({ where: { uuid } });

        if (!request || (!requester.seesAll && request.owner !== requester.subject)) throw ProblemError.notFound("Translation");

        return request;
    }

    private async view(request: Request): Promise<TranslationView> {
        const targets = await this.prisma.target.findMany({ where: { requestUuid: request.uuid }, orderBy: { language: "asc" } });

        return RequestViews.translation(request, targets);
    }
}
