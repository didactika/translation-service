import { z } from "zod";
import EnvironmentValues from "./environment-values";
import type { EnvironmentSection } from "../../types/config/environment-section.types";

/**
 * Where the translation engine is and how to reach it. The token is read from
 * `ENGINE_TOKEN_FILE` when it is set, otherwise from `ENGINE_TOKEN`. The
 * slots of the engine are shared by `ENGINE_PROCESSES` processes, each of
 * which sends at most its share at once.
 */
export const EngineEnvironmentSchema: EnvironmentSection = {
    shape: {
        ENGINE_URL: z.url({ protocol: /^https?$/ }).default("http://engine:8091"),
        ENGINE_TOKEN: z.string().optional(),
        ENGINE_TOKEN_FILE: z.string().optional(),
        ENGINE_TIMEOUT_MS: EnvironmentValues.integer(30 * 60 * 1000, 1000),
        ENGINE_BUSY_RETRY_MS: EnvironmentValues.integer(2000, 100),
        ENGINE_CAPACITY_REFRESH_MS: EnvironmentValues.integer(60_000, 1000),
        ENGINE_UNAVAILABLE_GRACE_MS: EnvironmentValues.integer(300_000, 0),
        ENGINE_PROCESSES: EnvironmentValues.integer(1, 1, 1000),
        ENGINE_URGENT_WAIT_MS: EnvironmentValues.integer(5000, 0, 600_000),
        ENGINE_NOT_RESIDENT_LIMIT: EnvironmentValues.integer(30, 1, 10_000),
    },
};
