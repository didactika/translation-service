import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import { RequestSource } from "@prisma/client";
import { HalPages } from "../../shared/http/hal-pages";
import { CurrentIdentity, RequireScope } from "../auth/auth.decorators";
import { AuditService } from "../audit/audit.service";
import { ImmediateTranslationSchema, LanguageCodeSchema, NoQuerySchema, ResultQuerySchema, TranslationBodySchema, TranslationListQuerySchema } from "./request.schemas";
import type { Requester, TranslationView } from "../../types/requests/requests.types";
import { ImmediateTranslationService } from "./immediate-translation.service";
import type { ImmediateResult } from "../../types/requests/immediate-translation.types";
import { RequestsService } from "./requests.service";
import type { Identity } from "../../types/auth/identity.types";
import type { ReplyLike } from "../../types/http/http.types";
import type { HalPage } from "../../types/http/hal.types";
import type { RequestLike } from "../../types/http/problem.types";

/**
 * `/v1/translations`: the same requests as the orders, and the reading of their
 * status, history and results; and `/v1/translate`, the immediate translation
 * of short texts.
 */
@Controller("v1")
export class TranslationsController {
    public constructor(
        private readonly requests: RequestsService,
        private readonly immediate: ImmediateTranslationService,
        private readonly audit: AuditService,
        private readonly hal: HalPages,
    ) {}

    /**
     * Asks for a translation. A repeated `request.uuid` answers 200 with the
     * request that already exists and creates no new work.
     *
     * @param identity - Who asks.
     * @param body - The request, as in the order `translate_content`.
     * @param query - Nothing: the route takes no parameter.
     * @param reply - The reply, to set 201 or 200.
     */
    @Post("translations")
    @RequireScope("translations:write")
    public async create(@CurrentIdentity() identity: Identity, @Body() body: unknown, @Query() query: unknown, @Res() reply: ReplyLike): Promise<void> {
        NoQuerySchema.parse(query);

        const submission = await this.requests.submit(TranslationsController.requester(identity), TranslationBodySchema.parse(body));

        if (submission.created) {
            this.audit.record({ subject: identity.subject, action: "request_translation", target: "translation", targetUuid: submission.request.uuid, result: "ok" });
        }

        reply.status(submission.created ? 201 : 200).header("content-type", "application/json").send(await this.requests.get(TranslationsController.requester(identity), submission.request.uuid));
    }

    /**
     * Lists translations, newest first, by status or by `reference`.
     *
     * @param identity - Who asks.
     * @param query - Filters and page.
     * @param request - The request, whose address the links repeat.
     * @returns One page in HAL.
     */
    @Get("translations")
    @RequireScope("translations:read")
    public async list(@CurrentIdentity() identity: Identity, @Query() query: unknown, @Req() request: RequestLike): Promise<HalPage<TranslationView>> {
        return this.hal.page(await this.requests.list(TranslationsController.requester(identity), TranslationListQuerySchema.parse(query)), request.url ?? "/v1/translations");
    }

    /**
     * Reads a translation: status, history and the state of each target language.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @param query - Nothing: the route takes no parameter.
     * @returns The translation.
     */
    @Get("translations/:uuid")
    @RequireScope("translations:read")
    public async get(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string, @Query() query: unknown): Promise<TranslationView> {
        NoQuerySchema.parse(query);

        return await this.requests.get(TranslationsController.requester(identity), uuid);
    }

    /**
     * Reads the result of one target language.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @param language - The target language.
     * @param query - The format.
     * @param reply - The reply, to set the content type.
     */
    @Get("translations/:uuid/targets/:language/result")
    @RequireScope("translations:read")
    public async result(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string, @Param("language") language: string, @Query() query: unknown, @Res() reply: ReplyLike): Promise<void> {
        const result = await this.requests.result(TranslationsController.requester(identity), uuid, LanguageCodeSchema.parse(language), ResultQuerySchema.parse(query));

        reply.status(200).header("content-type", result.contentType).send(result.body);
    }

    /**
     * Cancels a translation and erases what is left of it.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @param query - Nothing: the route takes no parameter.
     * @returns The translation after the cancellation.
     */
    @Delete("translations/:uuid")
    @HttpCode(202)
    @RequireScope("translations:write")
    public async cancel(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string, @Query() query: unknown): Promise<TranslationView> {
        NoQuerySchema.parse(query);

        const view = await this.requests.cancel(TranslationsController.requester(identity), uuid);

        this.audit.record({ subject: identity.subject, action: "cancel_translation", target: "translation", targetUuid: uuid, result: "ok" });

        return view;
    }

    /**
     * Translates short loose texts at once, without storing anything.
     *
     * @param body - The texts and the pair.
     * @param query - Nothing: the route takes no parameter.
     * @returns The translated texts and the route used.
     */
    @Post("translate")
    @HttpCode(200)
    @RequireScope("translations:write")
    public async translate(@Body() body: unknown, @Query() query: unknown): Promise<ImmediateResult> {
        NoQuerySchema.parse(query);

        return await this.immediate.translate(ImmediateTranslationSchema.parse(body));
    }

    private static requester(identity: Identity): Requester {
        return { subject: identity.subject, source: RequestSource.api, seesAll: identity.scopes.has("translations:read_all") };
    }
}

