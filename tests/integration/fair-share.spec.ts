import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import BlockFairShare from "../../src/modules/worker/block-fair-share";
import { createTestApplication, resetDatabase } from "../support/test-application";

const REQUESTS = {
    first: "1a2b3c4d-0000-4000-8000-000000000001",
    second: "1a2b3c4d-0000-4000-8000-000000000002",
    third: "1a2b3c4d-0000-4000-8000-000000000003",
    late: "1a2b3c4d-0000-4000-8000-000000000004",
    urgent: "1a2b3c4d-0000-4000-8000-000000000005",
};

describe("the fair share of the engine slots between requests", () => {
    let app: NestFastifyApplication;
    let clock = 0;

    const queueBlocks = async (requestUuid: string, count: number, priority = 100): Promise<void> => {
        const data = Array.from({ length: count }, (_, index) => {
            clock += 1;

            return {
                type: ProcessType.TRANSLATION_BLOCK,
                status: ProcessStatus.PENDING,
                priority,
                dedupeKey: `TRANSLATION_BLOCK|${requestUuid}|en|${index}`,
                availableAt: new Date(Date.parse("2026-01-01T00:00:00.000Z") + clock * 1000),
                details: { requestUuid, language: "en", index },
            };
        });

        await app.get(PrismaService).processQueue.createMany({ data });
    };

    const claim = async (slots: number, limit: number, fixedCap = 0): Promise<Record<string, number>> => {
        const claimed = await app.get(ProcessQueueService).claim([ProcessType.TRANSLATION_BLOCK], limit, "fair-share-test", BlockFairShare.condition(slots, fixedCap));
        const counts: Record<string, number> = {};

        for (const job of claimed) {
            const request = (job.details as { requestUuid: string }).requestUuid;

            counts[request] = (counts[request] ?? 0) + 1;
        }

        return counts;
    };

    const running = async (): Promise<Record<string, number>> => {
        const rows = await app.get(PrismaService).processQueue.findMany({ where: { status: ProcessStatus.PROCESSING } });
        const counts: Record<string, number> = {};

        for (const row of rows) {
            const request = (row.details as { requestUuid: string }).requestUuid;

            counts[request] = (counts[request] ?? 0) + 1;
        }

        return counts;
    };

    const finishOne = async (requestUuid: string): Promise<void> => {
        const prisma = app.get(PrismaService);
        const row = (await prisma.processQueue.findMany({ where: { status: ProcessStatus.PROCESSING }, orderBy: { id: "asc" } })).find((one) => (one.details as { requestUuid: string }).requestUuid === requestUuid)!;

        await prisma.processQueue.update({ where: { id: row.id }, data: { status: ProcessStatus.COMPLETED, dedupeKey: null } });
    };

    beforeAll(async () => {
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await resetDatabase(app);
    });

    it("gives one request every slot: 2 slots run 4 of its blocks", async () => {
        await queueBlocks(REQUESTS.first, 10);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 4 });
    });

    it("gives two requests one slot each: 2 blocks each", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 2, [REQUESTS.second]: 2 });
    });

    it("gives three requests their first block before any gets a second", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);
        await queueBlocks(REQUESTS.third, 10);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 2, [REQUESTS.second]: 1, [REQUESTS.third]: 1 });
        expect(await claim(2, 16)).toEqual({});
    });

    it("runs 3, 3 and 2 blocks of three requests on 4 slots, and 6, 5 and 5 on 8, as the documentation says", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);
        await queueBlocks(REQUESTS.third, 10);

        expect(await claim(4, 32)).toEqual({ [REQUESTS.first]: 3, [REQUESTS.second]: 3, [REQUESTS.third]: 2 });

        await resetDatabase(app);
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);
        await queueBlocks(REQUESTS.third, 10);

        expect(await claim(8, 32)).toEqual({ [REQUESTS.first]: 6, [REQUESTS.second]: 5, [REQUESTS.third]: 5 });
    });

    it("gives a request that arrives late the next free slot, ahead of the requests with many blocks queued", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);
        await claim(2, 16);
        await queueBlocks(REQUESTS.late, 10);
        await finishOne(REQUESTS.first);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.late]: 1 });
        expect(await running()).toEqual({ [REQUESTS.first]: 1, [REQUESTS.second]: 2, [REQUESTS.late]: 1 });

        await finishOne(REQUESTS.second);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 1 });
    });

    it("keeps priority: a request asked for through the API fills its share first, and the others still get the rest", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);
        await queueBlocks(REQUESTS.urgent, 10, 10);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.urgent]: 2, [REQUESTS.first]: 1, [REQUESTS.second]: 1 });
    });

    it("caps every request at WORKER_BLOCKS_PER_REQUEST when it is set", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 10);

        expect(await claim(2, 16, 1)).toEqual({ [REQUESTS.first]: 1, [REQUESTS.second]: 1 });
    });

    it("lets one request use the slots the others leave once they are done", async () => {
        await queueBlocks(REQUESTS.first, 10);
        await queueBlocks(REQUESTS.second, 1);
        await claim(2, 16);
        await finishOne(REQUESTS.second);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 2 });
        expect(await running()).toEqual({ [REQUESTS.first]: 4 });
    });

    it("walks every request with blocks waiting: twenty requests on 4 slots give the first block of the first eight", async () => {
        const many = Array.from({ length: 20 }, (_, index) => `2b3c4d5e-0000-4000-8000-${String(index + 1).padStart(12, "0")}`);

        for (const request of many) await queueBlocks(request, 3);

        expect(await claim(4, 32)).toEqual(Object.fromEntries(many.slice(0, 8).map((request) => [request, 1])));
    });

    it("leaves out a request whose blocks all wait for a later retry, and gives its share to the others", async () => {
        await app.get(PrismaService).processQueue.createMany({
            data: Array.from({ length: 3 }, (_, index) => ({
                type: ProcessType.TRANSLATION_BLOCK,
                status: ProcessStatus.RETRYING,
                priority: 100,
                dedupeKey: `TRANSLATION_BLOCK|${REQUESTS.late}|en|${index}`,
                availableAt: new Date(Date.now() + 3_600_000),
                details: { requestUuid: REQUESTS.late, language: "en", index },
            })),
        });
        await queueBlocks(REQUESTS.first, 10);

        expect(await claim(2, 16)).toEqual({ [REQUESTS.first]: 4 });
    });
});
