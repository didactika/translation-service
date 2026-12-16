import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProblemError } from "../../shared/http/problem.error";
import { EngineClient } from "../engine/engine.client";
import type { EngineTranslation } from "../../types/engine/engine.types";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineError } from "../engine/engine.error";
import type { ImmediateTranslation } from "../../types/requests/requests.types";
import type { ImmediateResult } from "../../types/requests/immediate-translation.types";

/**
 * Translates short loose texts at once, without storing anything, like an
 * online translator: the API asks the engine and answers with the result.
 * Larger content goes through `POST /v1/translations`. Being instant, a text
 * whose translation comes out broken is not held back: it is answered as the
 * model wrote it, and named in `errors` with its code; whoever wants another
 * try asks again.
 */
@Injectable()
export class ImmediateTranslationService {
    private readonly maxTexts: number;

    private readonly maxCharacters: number;

    public constructor(
        config: ConfigService,
        private readonly engine: EngineClient,
    ) {
        this.maxTexts = config.getOrThrow<number>("IMMEDIATE_MAX_TEXTS");
        this.maxCharacters = config.getOrThrow<number>("IMMEDIATE_MAX_CHARACTERS");
    }

    /**
     * Translates the texts.
     *
     * @param body - The texts and the pair.
     * @returns The translated texts, the route used and the texts that came out wrong.
     */
    public async translate(body: ImmediateTranslation): Promise<ImmediateResult> {
        const characters = body.texts.reduce((sum, text) => sum + text.length, 0);

        if (body.texts.length > this.maxTexts || characters > this.maxCharacters) {
            throw ProblemError.unprocessable("content_too_large", `Translate at most ${this.maxTexts} texts and ${this.maxCharacters} characters at once; ask for larger content with POST /v1/translations.`);
        }

        if (body.source_language === body.target_language) {
            return { source_language: body.source_language, target_language: body.target_language, texts: [...body.texts], route: { model: "copy", score: null }, errors: [] };
        }

        let answer: EngineTranslation;

        try {
            answer = await this.engine.translate(body.source_language, body.target_language, "texts", body.texts.map((text) => ({ text })), EngineCallKeys.immediate(randomUUID()), true, true);
        } catch (error) {
            if (!(error instanceof EngineError)) throw error;
            if (error.kind === "busy") throw new ProblemError(503, "engine_busy", "The translation engine is busy; try again in a few seconds.");
            if (error.kind === "rejected") throw ProblemError.unprocessable(error.code, error.message);

            throw new ProblemError(503, "engine_unavailable", "The translation engine does not answer now.");
        }

        const errors = (answer.broken_items ?? []).map((index) => ({ index, code: "translation_broken" }));

        return { source_language: body.source_language, target_language: body.target_language, texts: answer.items, route: answer.route, errors };
    }
}
