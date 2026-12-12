import { z } from "zod";
import { PageQuerySchema } from "../../types/api/api.schemas";

/** A language code as the catalogue writes it: ISO 639-1 or 639-3, with an optional region. */
export const LanguageCodeSchema = z.string().trim().toLowerCase().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, "must be a language code such as es or pt-br");

/** The `request` object: who asks and how they will recognise the answer. */
export const RequestObjectSchema = z.object({
    uuid: z.uuid().optional(),
    reference: z.string().max(200).optional(),
    priority: z.enum(["high", "normal", "low"]).default("normal"),
}).strict();

const TextItemSchema = z.object({
    text: z.string(),
    language: LanguageCodeSchema.optional(),
}).strict();

const SegmentItemSchema = z.object({
    start_ms: z.number().int().min(0),
    end_ms: z.number().int().min(0),
    text: z.string(),
    language: LanguageCodeSchema.optional(),
}).strict().refine((segment) => segment.end_ms >= segment.start_ms, { message: "end_ms must not be before start_ms" });

/** What is translated: loose texts, timed segments, or a whole document. */
export const ContentSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("texts"),
        items: z.array(z.union([z.string().transform((text) => ({ text })), TextItemSchema])).min(1),
    }).strict(),
    z.object({
        type: z.literal("segments"),
        items: z.array(SegmentItemSchema).min(1),
    }).strict(),
    z.object({
        type: z.literal("document"),
        format: z.enum(["plain", "markdown", "html"]),
        text: z.string().min(1),
    }).strict(),
]);

/** The body of `POST /v1/translations`, the same as the order without its envelope. */
export const TranslationBodySchema = z.object({
    request: RequestObjectSchema.default({ priority: "normal" }),
    source_language: LanguageCodeSchema,
    target_languages: z.array(LanguageCodeSchema).min(1).transform((languages) => [...new Set(languages)]),
    content: ContentSchema,
}).strict();

/** The envelope every message carries. */
const EnvelopeSchema = z.object({
    uuid: z.uuid(),
    fired_at: z.iso.datetime({ offset: true }),
});

/** The order `translate_content`: the same body, with the envelope and a required `request.uuid`. */
export const TranslateContentOrderSchema = EnvelopeSchema.extend({
    request: RequestObjectSchema.extend({ uuid: z.uuid() }),
    source_language: LanguageCodeSchema,
    target_languages: z.array(LanguageCodeSchema).min(1).transform((languages) => [...new Set(languages)]),
    content: ContentSchema,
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
    status: z.enum(["queued", "planning", "translating", "completed", "failed", "canceled"]).optional(),
    reference: z.string().max(200).optional(),
}).strict();

/** The shape of `GET /v1/translations/{uuid}/targets/{language}/result`. */
export const ResultQuerySchema = z.object({
    format: z.enum(["json", "vtt", "srt", "text"]).default("json"),
}).strict();

export type TranslationBody = z.infer<typeof TranslationBodySchema>;

export type TranslateContentOrder = z.infer<typeof TranslateContentOrderSchema>;

export type CancelTranslationOrder = z.infer<typeof CancelTranslationOrderSchema>;

export type ImmediateTranslation = z.infer<typeof ImmediateTranslationSchema>;

export type TranslationListQuery = z.infer<typeof TranslationListQuerySchema>;

export type ResultQuery = z.infer<typeof ResultQuerySchema>;
