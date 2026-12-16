import { z } from "zod";
import { PageQuerySchema } from "../../shared/http/page-query.schema";
import StorableTextUtils from "../../shared/utils/storable-text.utils";

/** A language code as the catalogue writes it: ISO 639-1 or 639-3, with an optional region. */
export const LanguageCodeSchema = z.string().trim().toLowerCase().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, "must be a language code such as es or pt-br");

/** What the `request` object holds. */
const REQUEST_SHAPE = {
    uuid: z.uuid().optional(),
    reference: z.string().max(200).optional(),
    priority: z.enum(["high", "normal", "low"]).default("normal"),
};

/** What a loose text given as an object holds. */
const TEXT_ITEM_SHAPE = {
    text: z.string(),
    language: LanguageCodeSchema.optional(),
};

/** What a timed segment holds. */
const SEGMENT_ITEM_SHAPE = {
    start_ms: z.number().int().min(0),
    end_ms: z.number().int().min(0),
    text: z.string(),
    language: LanguageCodeSchema.optional(),
};

/**
 * What is translated: loose texts, timed segments, or a whole document. The
 * API reads it strictly, refusing any field it does not know; an order reads
 * it tolerantly, dropping such a field, so that a sender may add fields
 * before this service reads them.
 *
 * @param strict - Whether a field that is not here is refused.
 * @returns The schema.
 */
const contentSchema = (strict: boolean) => {
    const object = strict ? z.strictObject : z.object;

    return z.discriminatedUnion("type", [
        object({
            type: z.literal("texts"),
            items: z.array(z.union([z.string().transform((text) => ({ text })), object(TEXT_ITEM_SHAPE)])).min(1),
        }),
        object({
            type: z.literal("segments"),
            items: z.array(object(SEGMENT_ITEM_SHAPE).refine((segment) => segment.end_ms >= segment.start_ms, { message: "end_ms must not be before start_ms" })).min(1),
        }),
        object({
            type: z.literal("document"),
            format: z.enum(["plain", "markdown", "html"]),
            text: z.string().min(1),
        }),
    ]);
};

/** The `request` object: who asks and how they will recognise the answer. */
export const RequestObjectSchema = z.strictObject(REQUEST_SHAPE);

/** What is translated, as the API reads it: strictly. */
export const ContentSchema = contentSchema(true);

/** The body of `POST /v1/translations`, the same as the order without its envelope. */
export const TranslationBodySchema = z.strictObject({
    request: RequestObjectSchema.default({ priority: "normal" }),
    source_language: LanguageCodeSchema,
    target_languages: z.array(LanguageCodeSchema).min(1).transform((languages) => [...new Set(languages)]),
    content: ContentSchema,
});

/**
 * The envelope every message carries. Orders are read tolerantly: a field this
 * version does not know, at any level, is dropped, so that a sender may add
 * fields before this service reads them.
 */
const EnvelopeSchema = z.object({
    uuid: z.uuid(),
    fired_at: z.iso.datetime({ offset: true }),
});

/** The order `translate_content`: the same body, read tolerantly, with the envelope and a required `request.uuid`. */
export const TranslateContentOrderSchema = EnvelopeSchema.extend({
    request: z.object({ ...REQUEST_SHAPE, uuid: z.uuid() }),
    source_language: LanguageCodeSchema,
    target_languages: z.array(LanguageCodeSchema).min(1).transform((languages) => [...new Set(languages)]),
    content: contentSchema(false),
});

/** The order `cancel_translation`. */
export const CancelTranslationOrderSchema = EnvelopeSchema.extend({
    request: z.object({ uuid: z.uuid() }),
});

/** The body of `POST /v1/translate`: loose texts translated at once. */
export const ImmediateTranslationSchema = z.object({
    source_language: LanguageCodeSchema,
    target_language: LanguageCodeSchema,
    texts: z.array(z.string()).min(1),
}).strict();

/** The filters of `GET /v1/translations`. */
export const TranslationListQuerySchema = PageQuerySchema.extend({
    status: z.enum(["queued", "planning", "translating", "completed", "partially_completed", "failed", "canceled"]).optional(),
    reference: z.string().max(200).refine((value) => StorableTextUtils.isStorable(value), "must be text without NUL characters or broken UTF-16").optional(),
}).strict();

/** The position a cursor of `GET /v1/translations` carries: the last request of the page before. */
export const TranslationListCursorSchema = z.object({
    created_at: z.iso.datetime(),
    uuid: z.uuid(),
}).strict();

/** The query of a route that takes none: any parameter is refused, as any field outside a body is. */
export const NoQuerySchema = z.object({}).strict();

/** The shape of `GET /v1/translations/{uuid}/targets/{language}/result`. */
export const ResultQuerySchema = z.object({
    format: z.enum(["json", "vtt", "srt", "text"]).default("json"),
}).strict();
