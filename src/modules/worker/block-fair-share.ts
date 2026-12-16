import { Prisma, ProcessStatus, ProcessType } from "@prisma/client";

/** How many blocks a worker runs per call the engine makes at once: twice, so that a slot never waits for the database. */
export const BLOCKS_PER_ENGINE_CALL = 2;

/**
 * Shares the slots of the engine fairly between the requests that have
 * blocks to translate, as a condition of the claim of `TRANSLATION_BLOCK`.
 *
 * Let S be the slots of the engine and N the requests with blocks running or
 * due. Each request may have at most `share = ceil(S / N)` calls in the engine
 * at once (N >= S gives one each; 2 slots and 1 request give both), which is
 * `2 x share` claimed blocks, since a worker runs twice as many blocks as the
 * engine has slots. With `WORKER_BLOCKS_PER_REQUEST` above zero the cap is
 * that number of blocks instead.
 *
 * The share is counted per request, not per target language: a request into
 * five languages is one piece of work for whoever asked, and counting its
 * languages would give it five times the share of a request into one.
 *
 * A due block is eligible when the blocks of its request already running,
 * plus the due blocks of the same request ahead of it (by priority, then age,
 * then id), stay under the cap: its *level*. The eligible blocks are then
 * ranked by priority, then level, then age, and only as many as the blocks the
 * workers can still run (`2 x S` minus those running) are offered to the
 * claim. Priority is kept (a request asked for through the API goes first),
 * and within one priority every request gets its first block before any gets
 * its second, so a request that arrives late is never starved by one with
 * many blocks queued. The claim keeps its own order and its `SKIP LOCKED`.
 *
 * The lookups read only the open rows of `TRANSLATION_BLOCK`, through the
 * claim index `(type, status, priority, available_at, id)`, once per claim:
 * the condition is a subquery that does not depend on the candidate.
 */
export default class BlockFairShare {
    /**
     * The condition of the claim.
     *
     * @param slots - The slots of the engine, all of them, as it last said.
     * @param fixedCap - `WORKER_BLOCKS_PER_REQUEST`: the most blocks of one request at once, or 0 for the fair share.
     * @returns SQL over the candidate row, aliased `candidate`.
     */
    public static condition(slots: number, fixedCap: number): Prisma.Sql {
        const engineSlots = Math.max(1, Math.floor(slots));
        const room = BLOCKS_PER_ENGINE_CALL * engineSlots;
        const block = Prisma.sql`${ProcessType.TRANSLATION_BLOCK}::"operations"."ProcessType"`;
        const processing = Prisma.sql`${ProcessStatus.PROCESSING}::"operations"."ProcessStatus"`;
        const waiting = Prisma.sql`${ProcessStatus.PENDING}::"operations"."ProcessStatus", ${ProcessStatus.RETRYING}::"operations"."ProcessStatus"`;

        return Prisma.sql`candidate."id" IN (
            WITH "open" AS (
                SELECT q."id", q."status", COALESCE(q."details"->>'requestUuid', '') AS "request", q."priority", q."available_at"
                FROM "operations"."process_queue" q
                WHERE q."type" = ${block}
                  AND (q."status" = ${processing} OR (q."status" IN (${waiting}) AND q."available_at" <= NOW()))
            ),
            "requests" AS (
                SELECT "request", count(*) FILTER (WHERE "status" = ${processing}) AS "running"
                FROM "open" GROUP BY "request"
            ),
            "cap" AS (
                SELECT CASE WHEN ${fixedCap}::int > 0 THEN ${fixedCap}::int
                            ELSE ${BLOCKS_PER_ENGINE_CALL}::int * CEIL(${engineSlots}::numeric / GREATEST(count(*), 1))::int END AS "blocks",
                       GREATEST(${room}::int - COALESCE(sum("running"), 0)::int, 0) AS "room"
                FROM "requests"
            ),
            "leveled" AS (
                SELECT w."id", w."priority", w."available_at",
                       r."running" + row_number() OVER (PARTITION BY w."request" ORDER BY w."priority", w."available_at", w."id") - 1 AS "level"
                FROM "open" w JOIN "requests" r ON r."request" = w."request"
                WHERE w."status" <> ${processing}
            ),
            "ranked" AS (
                SELECT l."id", row_number() OVER (ORDER BY l."priority", l."level", l."available_at", l."id") AS "rank"
                FROM "leveled" l CROSS JOIN "cap" c
                WHERE l."level" < c."blocks"
            )
            SELECT r."id" FROM "ranked" r CROSS JOIN "cap" c WHERE r."rank" <= c."room"
        )`;
    }
}
