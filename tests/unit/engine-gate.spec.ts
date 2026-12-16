import { describe, expect, it } from "vitest";
import { EngineGate } from "../../src/modules/engine/engine-gate";

describe("the gate in front of the engine", () => {
    it("refuses an urgent call as busy once its deadline passes without a free slot, and lets the others through in order", async () => {
        const gate = new EngineGate(1);
        let release: () => void = () => undefined;
        const running = gate.run(async () => await new Promise<void>((resolve) => { release = resolve; }));
        const started = Date.now();

        await expect(gate.run(async () => "late", true, 50)).rejects.toMatchObject({ kind: "busy", code: "engine_busy" });
        expect(Date.now() - started).toBeLessThan(1000);
        expect(gate.queued).toBe(0);

        const next = gate.run(async () => "next");

        await new Promise((resolve) => setImmediate(resolve));
        release();
        await running;

        await expect(next).resolves.toBe("next");
    });

    it("lets an urgent call through ahead of the waiting ones when a slot frees up in time", async () => {
        const gate = new EngineGate(1);
        const order: string[] = [];
        let release: () => void = () => undefined;
        const running = gate.run(async () => await new Promise<void>((resolve) => { release = resolve; }));
        const normal = gate.run(async () => { order.push("normal"); });
        const urgent = gate.run(async () => { order.push("urgent"); }, true, 1000);

        await new Promise((resolve) => setImmediate(resolve));
        release();
        await Promise.all([running, normal, urgent]);

        expect(order).toEqual(["urgent", "normal"]);
    });
});
