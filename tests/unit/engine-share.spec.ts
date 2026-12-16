import { describe, expect, it } from "vitest";
import { EngineClient } from "../../src/modules/engine/engine.client";

describe("the slots of the engine shared among the worker replicas", () => {
    it("says nothing when the slots divide evenly", () => {
        expect(EngineClient.unevenShare(4, 1)).toBeNull();
        expect(EngineClient.unevenShare(4, 2)).toBeNull();
        expect(EngineClient.unevenShare(4, 4)).toBeNull();
    });

    it("warns that slots stay idle when they do not divide evenly", () => {
        expect(EngineClient.unevenShare(4, 3)).toContain("1 of the 4 slots of the engine stay idle");
        expect(EngineClient.unevenShare(8, 3)).toContain("2 of the 8 slots of the engine stay idle");
    });

    it("warns that calls are refused when there are more replicas than slots", () => {
        expect(EngineClient.unevenShare(2, 3)).toContain("the 1 beyond the slots are refused with 429");
    });
});
