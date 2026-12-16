import EnvironmentValues from "./environment-values";
import type { EnvironmentSection } from "../../types/config/environment-section.types";

/**
 * What a request may hold, how it is cut into blocks, what the immediate
 * translation of `POST /v1/translate` accepts and how long a result is kept.
 */
export const TranslationEnvironmentSchema: EnvironmentSection = {
    shape: {
        MAX_UNITS: EnvironmentValues.integer(50_000, 1, 1_000_000),
        MAX_CHARACTERS: EnvironmentValues.integer(5_000_000, 1000),
        MAX_TARGETS: EnvironmentValues.integer(20, 1, 200),
        UNIT_MAX_CHARACTERS: EnvironmentValues.integer(20_000, 100),
        BLOCK_UNITS: EnvironmentValues.integer(200, 1, 5000),
        IMMEDIATE_MAX_TEXTS: EnvironmentValues.integer(100, 1, 5000),
        IMMEDIATE_MAX_CHARACTERS: EnvironmentValues.integer(10_000, 100),
        RESULT_RETENTION_HOURS: EnvironmentValues.integer(168, 1),
    },
};
