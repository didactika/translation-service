import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { TranslateContentOrderSchema } from "../../src/modules/requests/request.schemas";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { createTestApplication, resetDatabase } from "../support/test-application";

describe("a burst of orders on a small connection pool", () => {
    let app: NestFastifyApplication;

    beforeAll(async () => {
        process.env.DB_CONNECTION_LIMIT = "2";
        process.env.DB_POOL_TIMEOUT = "5";
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        delete process.env.DB_CONNECTION_LIMIT;
        delete process.env.DB_POOL_TIMEOUT;
    });

    it("takes more orders at once than the pool has connections, without waiting for a connection it already holds", async () => {
        const orders = Array.from({ length: 12 }, (_, index) => TranslateContentOrderSchema.parse({
            uuid: randomUUID(),
            fired_at: new Date().toISOString(),
            request: { uuid: randomUUID(), priority: "normal" },
            source_language: "es",
            target_languages: ["en"],
            content: { type: "texts", items: [`Hola ${index}`] },
        }));

        const results = await Promise.allSettled(orders.map(async (order) => await app.get(RequestsService).submitOrder(order)));

        expect(results.filter((result) => result.status === "rejected")).toEqual([]);
        expect(await app.get(PrismaService).request.count({ where: { uuid: { in: orders.map((order) => order.request.uuid) } } })).toBe(12);
    });
});
