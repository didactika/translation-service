import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OpenApiContract } from "../support/contract";
import { FakeEngine } from "../support/fake-engine";
import { createTestApplication, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";

describe("the limit of requests", () => {
    const engine = new FakeEngine();
    const contract = new OpenApiContract();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    beforeAll(async () => {
        process.env.RATE_LIMIT_PER_MINUTE = "3";
        await engine.start();
        keys = await writeKeys([{ id: "busy", scopes: ["translations:read"] }, { id: "quiet", scopes: ["translations:read"] }]);
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
        process.env.RATE_LIMIT_PER_MINUTE = "100000";
    });

    const call = async (url: string, authorization?: string) => {
        const response = await app.inject({ method: "GET", url, headers: authorization === undefined ? {} : { authorization } });
        const contentType = String(response.headers["content-type"] ?? "");

        return { status: response.statusCode, problems: contract.check({ method: "GET", route: url, status: response.statusCode, contentType, body: JSON.parse(response.body) }), code: (JSON.parse(response.body) as { code?: string }).code };
    };

    it("counts each identity apart across every route, failed authentications by address, refuses a blocked address before any credential, and never counts the health routes", async () => {
        const busy = [];

        for (const url of ["/v1/routes", "/v1/languages", "/v1/routes", "/v1/languages"]) busy.push(await call(url, keys.busy!.header.authorization));

        const quiet = await call("/v1/routes", keys.quiet!.header.authorization);
        const anonymous = [];

        for (const url of ["/v1/routes", "/v1/languages", "/v1/routes", "/v1/languages"]) anonymous.push(await call(url, `Bearer svk_busy.${"A".repeat(43)}`));

        const health = [await call("/health/live"), await call("/health/ready")];
        const quietAgain = await call("/v1/routes", keys.quiet!.header.authorization);

        expect(busy.map((answer) => answer.status)).toEqual([200, 200, 200, 429]);
        expect(busy[3]!.code).toBe("rate_limited");
        expect(quiet.status).toBe(200);
        expect(anonymous.map((answer) => answer.status)).toEqual([401, 401, 401, 429]);
        expect(health.map((answer) => answer.status)).toEqual([200, 200]);
        expect([quietAgain.status, quietAgain.code]).toEqual([429, "rate_limited"]);
        expect([...busy, quiet, ...anonymous, ...health, quietAgain].flatMap((answer) => answer.problems)).toEqual([]);
    });
});
