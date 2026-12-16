import { Prisma } from "@prisma/client";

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
 * The condition does not depend on the candidate, so it runs once per claim,
 * and it reads per request rather than per block: the requests with blocks
 * waiting are walked one by one along the index
 * `process_queue_block_request_idx` (request, priority, age, id of the
 * blocks waiting), and of each only the first blocks that can still fit in
 * its cap and in the room are read. A backlog of tens of thousands of blocks
 * costs a few index reads per request instead of a read, a sort and a
 * numbering of every block at every claim. The literals of type and status
 * are written into the SQL, not bound, so that the planner can match the
 * predicate of that partial index.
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
        const request = Prisma.sql`COALESCE(q."details"->>'requestUuid', '')`;
        const waiting = Prisma.sql`q."type" = 'TRANSLATION_BLOCK' AND q."status" IN ('PENDING', 'RETRYING')`;

        return Prisma.sql`candidate."id" IN (
            WITH RECURSIVE "waiting" ("request") AS (
                (SELECT ${request} FROM "operations"."process_queue" q WHERE ${waiting} ORDER BY 1 LIMIT 1)
                UNION ALL
                SELECT (SELECT ${request} FROM "operations"."process_queue" q WHERE ${waiting} AND ${request} > w."request" ORDER BY 1 LIMIT 1)
                FROM "waiting" w WHERE w."request" IS NOT NULL
            ),
            "running" AS (
                SELECT ${request} AS "request", count(*) AS "running"
                FROM "operations"."process_queue" q
                WHERE q."type" = 'TRANSLATION_BLOCK' AND q."status" = 'PROCESSING'
                GROUP BY 1
            ),
            "requests" AS (
                SELECT "request", max("running") AS "running" FROM (
                    SELECT w."request", 0 AS "running" FROM "waiting" w
                    WHERE w."request" IS NOT NULL
                      AND EXISTS (SELECT 1 FROM "operations"."process_queue" q WHERE ${waiting} AND ${request} = w."request" AND q."available_at" <= NOW())
                    UNION ALL
                    SELECT "request", "running" FROM "running"
                ) "both" GROUP BY "request"
            ),
            "cap" AS (
                SELECT CASE WHEN ${fixedCap}::int > 0 THEN ${fixedCap}::int
                            ELSE ${BLOCKS_PER_ENGINE_CALL}::int * CEIL(${engineSlots}::numeric / GREATEST(count(*), 1))::int END AS "blocks",
                       GREATEST(${room}::int - COALESCE(sum("running"), 0)::int, 0) AS "room"
                FROM "requests"
            ),
            "leveled" AS (
                SELECT b."id", b."priority", b."available_at", r."running" + b."position" - 1 AS "level"
                FROM "requests" r CROSS JOIN "cap" c
                CROSS JOIN LATERAL (
                    SELECT q."id", q."priority", q."available_at", row_number() OVER (ORDER BY q."priority", q."available_at", q."id") AS "position"
                    FROM "operations"."process_queue" q
                    WHERE ${waiting} AND ${request} = r."request" AND q."available_at" <= NOW()
                    ORDER BY q."priority", q."available_at", q."id"
                    LIMIT GREATEST(LEAST(c."blocks" - r."running", c."room"), 0)
                ) b
            ),
            "ranked" AS (
                SELECT l."id", row_number() OVER (ORDER BY l."priority", l."level", l."available_at", l."id") AS "rank"
                FROM "leveled" l
            )
            SELECT r."id" FROM "ranked" r CROSS JOIN "cap" c WHERE r."rank" <= c."room"
        )`;
    }
}
