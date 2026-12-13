import { Controller, Get } from "@nestjs/common";
import { RequireScope } from "../auth/auth.decorators";
import { EngineClient } from "../engine/engine.client";
import type { EngineCapacity, EngineRoute } from "../../types/engine/engine.types";
import { EngineError } from "../engine/engine.error";
import { ProblemError } from "../../shared/http/problem.error";

/** What the translation engine can do now: its pairs, its languages and its capacity. */
@Controller("v1")
export class EngineInfoController {
    public constructor(private readonly engine: EngineClient) {}

    /**
     * Every pair the service translates, with the model and the score of its route.
     *
     * @returns The routes, by source and target.
     */
    @Get("routes")
    @RequireScope("translations:read")
    public async routes(): Promise<{ items: EngineRoute[] }> {
        const { routes } = await this.read(async () => await this.engine.routes());

        return { items: routes };
    }

    /**
     * The languages the service translates from or into.
     *
     * @returns The languages, in alphabetical order, with the languages each one translates into.
     */
    @Get("languages")
    @RequireScope("translations:read")
    public async languages(): Promise<{ items: { language: string; targets: string[] }[] }> {
        const { routes, languages } = await this.read(async () => await this.engine.routes());

        return {
            items: [...languages].sort().map((language) => ({ language, targets: routes.filter((route) => route.source === language).map((route) => route.target).sort() })),
        };
    }

    /**
     * The capacity of the engine: slots, threads, batch size, memory budget and models.
     *
     * @returns The capacity.
     */
    @Get("operations/engine")
    @RequireScope("operations:read")
    public async capacity(): Promise<EngineCapacity> {
        return await this.read(async () => await this.engine.capacity());
    }

    private async read<T>(call: () => Promise<T>): Promise<T> {
        try {
            return await call();
        } catch (error) {
            if (error instanceof EngineError) throw new ProblemError(503, "engine_unavailable", "The translation engine does not answer now.");

            throw error;
        }
    }
}
