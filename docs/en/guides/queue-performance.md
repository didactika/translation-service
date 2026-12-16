---
title: Queue and database performance
summary: What the queue, the claims and the processes of the control plane cost in the database, in processor and in memory with thousands of blocks waiting, how it was measured, what was changed because of it and which settings follow for production.
order: 115
---

The engine does the translating; everything else is a queue in PostgreSQL that four processes read and write. This page holds what that queue costs when a bulk of requests arrives at once, how it was measured, what was changed because of the measurements and what to set in production.

## How it was measured

| Item | Value |
|---|---|
| Database | PostgreSQL 17 in a container of its own, limited to 4 cores |
| Broker | RabbitMQ 4 in a container on the same 4 cores |
| Engine | A fake engine with the interface of `engine/v1`: 8 slots, 15 ms per block, no model |
| Processes | The four processes of the control plane, built from the repository, with the values of `.env.example` and `BLOCK_UNITS=4` |
| Volumes | 2 000, 20 000 and 100 000 rows in `process_queue` and as many requests: 5 % waiting for their plan, 40 % of the rows blocks waiting, 20 per language and 2 languages per request, the rest finished over the retention periods |

Two kinds of measurement were taken:

- **Each statement on its own.** Every statement the processes run often (the claims, the counts, the lease sweep, the writes of a result, the retention deletes, the lists of the API, the outbox and inbox of the bus) was run with `EXPLAIN (ANALYZE, BUFFERS)` five times on each volume; the tables give the median. Before means the code of version 1.0.0 with PostgreSQL's defaults; after means this version, whose connections open with `jit=off`.
- **The processes under a bulk.** A database of the latest migrations, 30 to 60 seconds idle, then 2 000 orders `translate_content` of 40 texts into 2 languages (40 000 blocks) sent at once to the bus, until all were completed and every event was published, then 30 seconds idle again. Each process recorded its processor and its memory every second, and `pg_stat_statements` every statement.

## The statements

Milliseconds, median of five runs, at 2 000 / 20 000 / 100 000 rows. Between two series on the same data the medians moved by up to a third; the differences that matter are of ten times and more.

| Statement | Before | After | What changed |
|---|---|---|---|
| Claim of one block | 2.9 / 17 / 125 | 1.7 / 3.8 / 7.3 | The fair share walks the requests with blocks waiting and reads only the first blocks of each |
| Claim of sixteen blocks | 2.0 / 19 / 116 | 2.1 / 3.9 / 7.0 | The same |
| Claim of a plan | 0.6 / 0.7 / 3.6 | 0.6 / 1.5 / 1.8 | Unchanged |
| Claim of every kind of the worker in one statement (`claimEach`) | One statement per kind | 1.9 / 5.8 / 21 | The claims of each kind together, in one statement and one commit |
| Claim of a kind with nothing due | 0.4 / 0.3 / 0.4 | 0.4 / 0.4 / 0.2 | Unchanged; asked for far less often (below) |
| Orders taken along by an intake job | 0.2 / 0.2 / 0.3 | 0.3 / 0.3 / 0.1 | Unchanged |
| Count of the waiting work (log line, once a minute) | 0.4 / 1.3 / 5.6 | 0.4 / 1.2 / 3.7 | Unchanged |
| Recovery of expired leases | 0.2 / 0.1 / 0.2 | 0.2 / 0.2 / 0.1 | Unchanged |
| Result of a job | 0.3 / 0.2 / 0.3 | 0.4 / 0.3 / 0.1 | The same statement, without a `BEGIN` and a `COMMIT` of its own |
| Queue by type and status | Every job kept | 0.5 / 2.9 / 7.5 | Only the jobs that wait, run or failed, reused for five seconds |
| Outbox: next events to publish | 0.4 / 1.2 / 5.6 | 0.5 / 1.3 / 3.3 | Unchanged |
| Inbox: an order received | 0.2 / 0.2 / 0.2 | 0.2 / 0.1 / 0.1 | Unchanged |
| List, first page with its count | 0.2 / 1.1 / 5.1 | 0.3 / 1.1 / 3.4 | Unchanged |
| List by cursor | 0.2 / 0.3 / 0.3 | 0.4 / 0.4 / 0.2 | Unchanged |
| List of the failed ones | 0.3 / 0.4 / 1.3 | 0.3 / 0.6 / 0.7 | Unchanged |
| Retention, one batch of 5 000 finished jobs | 0.9 / 2.9 / 22 | 0.7 / 4.4 / 12 | Unchanged |
| Retention, one batch of 5 000 published events | 1.5 / 14 / 51 | 1.9 / 18 / 27 | Unchanged |

Three findings explain most of the table:

- **The fair share read every block.** To share the slots between requests, the old claim of a block read every block running or due, numbered them per request and ranked them, at every claim: at 40 000 blocks waiting, 125 ms, and a worker running sixteen blocks claims several times a second. The claim now walks the requests with blocks waiting one by one along the partial index `process_queue_block_request_idx` (request, then the order of the claim, of the blocks pending or retrying) and reads of each only the blocks that can still fit in its cap and in the room left: a few index reads per request. The shares are the same.
- **JIT.** PostgreSQL compiles a statement to machine code when the planner estimates it costs more than `jit_above_cost`. The claims have subqueries that the planner prices as if they ran once per row, so they crossed that line and were compiled at every call. The statements of a queue are short and run thousands of times; compiling them never pays.
- **Statistics taken before a bulk.** A bulk of 2 000 requests is a few per cent of a table that keeps a month, below the ten per cent after which PostgreSQL analyzes a table again by default, and the planner then chooses with figures that no longer hold. The queue and the tables its jobs update are now analyzed after 2 % of their rows change.

The retention deletes read whole tables and were left as they are: they run once an hour, take milliseconds, and an index for them would be paid by every write of the outbox and the queue.

## The processes under a bulk

PostgreSQL kept its data in memory for these two runs, so that a commit costs what it costs on a fast disk. On the volume of the workstation a flush to disk took 10 ms, and both versions were then bound by their commits: more than 1 500 seconds before and 1 324 after for the 2 000 translations, while the time the database spent executing statements fell from 130.7 to 89.2 ms per second. Before is version 1.0.0; after is this version. Memory is the resident memory of each process, measured on Windows.

| Measure | Before | After |
|---|---|---|
| Time until the 2 000 were completed | 480 s | 215 s |
| Use of the slots of the engine | 23 % | 49 % |
| Statements per translation | 381 | 295 |
| Execution time in the database per translation | 115.4 ms | 80.8 ms |
| Processor of the PostgreSQL container, average | 90 % | 150 % |
| Reconnection errors of the publisher | 478 | 0 |
| Statements per second, idle | 1.5 | 0.7 |

| Process | Processor idle | Memory idle | Processor under the bulk, average / p95 | Memory under the bulk | JavaScript heap under the bulk |
|---|---|---|---|---|---|
| `api` | 0.6 % | 147 MiB | 2.0 / 8 % | 256 MiB | 89 MiB |
| `worker` | 0.4 % | 148 MiB | 70.3 / 103 % | 434 MiB | 261 MiB |
| `publisher` | 0.4 % | 140 MiB | 3.1 / 9 % | 242 MiB | 87 MiB |
| `subscriber` | 0.3 % | 150 MiB | 1.6 / 2 % | 310 MiB | 152 MiB |

## What changed

| Change | Why |
|---|---|
| Every connection opens with `jit=off` | See JIT above. Not set when `pgbouncer=true`, because PgBouncer refuses startup options, nor when the address sets `options` of its own |
| The pool takes its size and its wait from `DB_CONNECTION_LIMIT` and `DB_POOL_TIMEOUT`, or from `connection_limit` and `pool_timeout` of the address | `pg` ignored both: every process opened ten connections, whatever `DB_CONNECTION_LIMIT` said, and a query waited for one for ever |
| The fair share of the blocks walks the requests along a new partial index | See above; the index is built `CONCURRENTLY`, in a migration of its own, so that it never blocks the workers on a queue of production size |
| A pass does not ask again, within `refillMs`, for a kind of work that came back short | Asking for every kind after every job that ends was one statement per kind per job for nothing. Each route names the kinds it feeds (`feeds`), which are asked for again as soon as one of its jobs ends: an order feeds plans, a plan feeds blocks and assemblies, a block feeds assemblies |
| The result of a job is one statement | A transaction around a single statement cost a `BEGIN` and a `COMMIT` per job |
| A worker claims every kind of work in one statement (`claimEach`) and writes the results of the jobs that ended together in one (`saveMany`) | One statement and one commit per kind and per job became one per look at the queue; a failed job is still written on its own, in the transaction that fails what it belongs to |
| The outbox is claimed in one statement and the confirmed publications are written together (`BatchedOutbox`); the metric events of the bus are written in batches (`BatchedMetricsSink`) | The connector read eight times the batch, claimed each row with its own `UPDATE`, completed each with another, and wrote each metric with its own `INSERT` |
| The publisher reconnects only when its connection is down (`SteadyEventPublisher`) | The library closed and reopened the connection for every message the broker returned for having no queue bound, which is every event nobody listens to: hundreds of reconnections and heartbeat errors in a bulk |
| The queue counts of the operations routes leave finished jobs out and are reused for five seconds | Every scrape read every job kept |
| `process_queue`, `request`, `target`, `block`, `outbox_events` and `inbox_events` are analyzed after 2 % and vacuumed after 5 % of their rows change | See statistics above; the dead rows of the updates also stay out of the claim index |

## Settings for production

| Setting | Value | Why |
|---|---|---|
| Memory limit of `worker` | 1 GiB | Under the bulk the worker used at most 434 MiB, of which 261 MiB of JavaScript heap. Node 24 in a container sets its heap limit to about half the memory limit (259 MiB at 512 MiB, 432 at 768 MiB, 560 at 1 GiB, 864 at 1.5 GiB): 1 GiB leaves twice the heap it used |
| Memory limit of `api` and `publisher` | 512 MiB | They used at most 256 MiB, with less than 100 MiB of heap |
| Memory limit of `subscriber` | 768 MiB | It used at most 310 MiB, with 152 MiB of heap: the orders carry the whole content to translate |
| Memory request of every process | 192 MiB, 256 MiB for `worker` | Every process held about 150 MiB idle; a request below what a process holds idle lets the scheduler place more than the node has |
| Processor | Requests as they are, no limit | Idle, each process used less than 1 % of a core; under the bulk the worker used about 70 % of one |
| `NODE_OPTIONS` | Not set | The default heap limit already follows the memory limit of the container |
| `DB_CONNECTION_LIMIT` | 10, the default | Ten connections per process were enough for the bulk; raise it only for a worker whose engine has many more slots |
| PostgreSQL | `jit=off` comes from the service; behind PgBouncer, `ALTER ROLE ... SET jit = off` | See JIT above |
| Disk of PostgreSQL | Measure it with `pg_test_fsync` | Every job ends in a few commits; at 10 ms per flush the queue could not go faster than the figures above, whatever the code |
| `WORKER_POLL_MIN_MS`, `WORKER_POLL_MAX_MS`, `PUBLISH_INTERVAL_MS` | As they are (500, 5000, 2000) | Idle, the four processes together ran less than one statement per second |

## Repeating the measurement

The figures above come from scripts kept outside the repository, which seed a database with the volumes above and replay the statements of the code with `EXPLAIN (ANALYZE, BUFFERS)`. To measure a deployment as it is, read `pg_stat_statements` during a bulk: the claims (`WITH "candidates" AS MATERIALIZED`) should stay in single milliseconds, and `SHOW jit` on a connection of the service should answer `off`.
