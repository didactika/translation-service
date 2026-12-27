# Changelog

Every change that matters to whoever deploys or calls the service. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- `POST /v1/translate` answers a text whose translation comes out broken, even on a second try, as
  the model wrote it, and names it in the new `errors` (`[{index, code: "translation_broken"}]`,
  empty when every text came out well). It no longer answers `422 translation_broken`, not even
  when every text is broken: being instant, nothing is held back, and whoever wants another try asks
  again. The engine takes `keep_broken: true` for this; without it, requests behave as before.

- A few pieces that the engine cannot translate no longer fail their whole language. A piece whose
  two translations come out broken is left empty (or as it was, when it is a single short word),
  the engine returns its position in `broken_items`, and the language ends `done` with the piece
  listed in its new `review` (`[{index, reason: "broken"}]`): in the API (`targets[].review` and
  the result) and in every part of `translation_completed`. Before, three broken pieces in a row
  failed the language with `translation_broken`: a transcription with a dozen seconds of a word
  repeated in a loop lost every language of a seventy-minute video. `translation_broken` is now
  given only when every piece of a call comes out broken. New columns `block.broken` and
  `target.review` (migration `20261217100000_review_of_broken_units`, constant defaults, no table
  rewrite).

### Fixed

- `keys --event-keys` refuses a `--types` that names no type (`""` or `" , "`). `" , "` printed a
  trusted key with `types: []`, which may sign every message: look for that in
  `EVENT_TRUSTED_KEYS_FILE` and replace it with the types of its service.
- `keys --expires` takes only an ISO 8601 date, or a date and time with `Z` or an offset. An empty
  value issued a key that never expired, a time without an offset was read as the local time of
  the machine, and a day that does not exist, such as `2030-02-31`, was moved into the next month.
- Engine: a repetition the original already has is no longer taken for a loop of the model. A
  speaker who says "bla bla bla bla bla bla bla bla" is translated with the same repetition, and
  that translation was counted as broken three times until the language failed; now only an empty
  or far too long translation of such a text is broken (`repeats_itself` in
  `translation_engine/text.py`).
- Engine: two slots with batches of 2048 tokens, the production setting, ran out of the 3.5 GiB
  of the production container in 3 of 4 measured runs (3.4 to 3.5 GiB before it was killed). The
  allocators kept what the threads of CTranslate2 freed: glibc gave every thread an arena of its own
  and Intel MKL kept freed buffers per thread. The engine now sets `MALLOC_ARENA_MAX=2` (with
  `mallopt`) and `MKL_DISABLE_FAST_MM=1` before it loads any model, unless the environment
  already sets them; the same work peaks at 2.0 to 2.6 GiB at the same speed
  (`translation_engine/runtime.py`).
- Engine: the tokens per batch are planned from the memory: the memory left after the models is
  shared among the slots at the measured memory per token of the hungriest model, at most its own
  batch, in steps of 64; a slot is dropped while it would get fewer than 256 tokens. The library
  gives each built-in model `token_memory_kb` and the memory it takes once loaded, both measured;
  `slot_memory_mb`, which ignored the batch, is read from older routes files as memory spread over
  their batch. The log gives the memory the plan expects at its peak, and says when slots and
  batches fixed by hand need more than the budget.
- Engine: in a container pinned to a set of cores, the teams of threads of the models (two models ×
  slots × threads) outnumbered the processors OpenMP sees, so OpenMP stopped spinning between the
  steps of a batch and the engine used 4.8 of its 8 cores; the engine now warns at start when that
  happens, with what to change. A CPU quota, as in production, does not have the problem.
- Worker: when the slots of the engine are not a multiple of `ENGINE_WORKER_REPLICAS`, the worker
  warns that slots stay idle (4 slots and 3 replicas: one) or that calls will be refused (2 slots and
  3 replicas); each replica sends the slots divided by the replicas, rounded down.
- Publisher: the messaging library closed and opened its AMQP connection again for every message
  the broker returned for having no queue bound, which is every event nobody listens to: hundreds of
  reconnections and heartbeat errors in a bulk of 2 000, and publications in flight failed with the
  connection. `SteadyEventPublisher` reconnects only when the connection is really down, as in the
  captioning service.
- `DB_CONNECTION_LIMIT` and `DB_POOL_TIMEOUT` now apply also with `DATABASE_URL` set, before the
  `connection_limit` and `pool_timeout` of the address.
- Worker: a job that failed for good read its request through the shared client inside the
  transaction that fails it, holding one connection and waiting for a second; it reads through the
  transaction now.
- Database pool: `connection_limit` and `pool_timeout` of the address (`DB_CONNECTION_LIMIT`,
  `DB_POOL_TIMEOUT`) were ignored by `pg`, which opened ten connections whatever they said and let
  a query wait for one for ever. The pool now takes both from the address.
- `tools/bench.mjs` read pages as `{ items, next_cursor }`, which the API no longer answers, and
  waited an hour for requests it could not see; it reads the HAL pages by cursor.
- Documents: the Markdown inline markup, the separator rows of Markdown tables and the tags of HTML
  were found with regular expressions that took polynomial time on crafted input (50 000 `<!--`
  took seconds); they are now found by scanners that run in linear time and give the same pieces.
- Orders: a message whose id holds a NUL character came back from the queue for ever, because the
  inbox could not record it. The inbox (`StorableInbox`, now in `src/modules/events/`) records a copy with NUL and halves of surrogate pairs written as U+FFFD in
  the payload, the properties, the id, the type, the routing key and the error of a transition.
  `StorableTextUtils` is now `StorableText`.
- API limit of requests: `RATE_LIMIT_PER_MINUTE` is now kept by the auth guard (`RequestLimiter`),
  per identity over every route together once its credential is checked, and per address for failed
  authentications; an address past it is refused before any credential is checked. The limit ran
  before authentication, so it counted every caller behind one address (a gateway, an ingress) in
  one budget, and it counted each route apart. The health routes are never counted.
  `@nestjs/throttler` is no longer a dependency.
- API: `translations:read_all` let a caller cancel the translations of others, those of orders
  included; canceling now requires being the requester (`404` otherwise).
- API: a NUL character or broken UTF-16 in the `reference` filter of `GET /v1/translations` answers
  `400` instead of `500`; `page` and `limit` take decimal digits only (`0x10`, `1e1` answer `400`).
- Orders: when the database refuses a batch of orders recorded together, each is written alone, so
  that one order it refuses never sends the others of its batch to the dead-letter queue.
- API: a service key stops working at its `expires_at` even while it is remembered; it worked up to
  a minute longer.
- API: a `cursor` whose position is not one the service writes (a `created_at` that is not a date, a
  `uuid` that is not a uuid) answers `400 invalid_request` instead of `500`.
- API: a body sent as `text/plain` or `application/x-www-form-urlencoded` answers
  `415 unsupported_media_type`, as documented, instead of being read and refused field by field;
  `413` and `415` are in the OpenAPI document.
- API: a `request.uuid` used by another requester answers `409 request_uuid_taken` also to a caller
  with `translations:read_all`, which got `200` with the request of someone else.
- API: a result past its `expires_at` answers `410 result_expired` at once; it was served until the
  retention job deleted it.
- API: `GET` and `DELETE /v1/translations/{uuid}`, `POST /v1/translations` and `POST /v1/translate`
  refuse a query parameter they do not take with `400`, like the other routes.
- A cancellation withdraws the plan of a request still `queued`, with its other queued jobs.
- Events give back an empty `request.reference` unchanged; it was left out.
- Orders are read tolerantly at every level: a field the schema does not have inside `request`,
  `content` or its items is ignored, as at the root and as the AsyncAPI document allows, instead of
  making the order be dropped without an answer. The API body stays strict. AsyncAPI gives the
  pattern of a language code. The example cursor of
  the OpenAPI document is one the service writes.
- Tests: the application under test is built as the service builds it (query string parser, JSON
  only, security headers), and the contract checks refuse an answer, an event or a content type the
  contracts do not describe.

- Worker: a kind of work may have a maximum runtime (`maxRuntimeMsFor`); a run past it has its
  signal aborted, so work that can stop does, and counts as a failed attempt, so a stuck call never
  holds a slot for ever. Runners receive the signal. Queueing takes a delay measured by the database
  clock (`delayMs`). A kind with no runner fails instead of being reported as canceled.
- Engine threads: slots × threads per slot stay within the cores of the container. The threads
  per slot are planned as the cores divided by the slots, at most 8 (with `ENGINE_SLOTS=2` on 8
  cores, 2 × 4), and `ENGINE_THREADS_PER_SLOT` set by hand is cut when it does not fit. A call
  now cuts its sentences into batches of similar length itself and hands them to its CTranslate2
  model one at a time, so it uses one of the model's teams of threads: two calls on two models no
  longer take every team of both. The tokenizers, NumPy and OpenMP run on one thread unless the
  environment says otherwise. The first line of the log and `GET /engine/v1/capacity` (and so
  `GET /v1/operations/engine`) give `thread_budget`.
- `created_at` and `updated_at` are stamped by the database clock: triggers set `created_at` on
  every insert and `updated_at` on every insert and update, for every table of the service (the
  tables of the bus library excepted), with `clock_timestamp()` so rows of one transaction keep
  their order. Prisma stamped them with the clock of the host that wrote, which drifts between
  replicas.
- Worker: the result of a job is written only while its worker still holds the lease, in the
  same statement that checks it; a worker whose lease expired, or that handed its work back on
  shutdown, has its result and everything written with it discarded (`LeaseLostError`). Recovering
  an expired lease counts the lost run as an attempt, so a job that keeps stopping its worker fails
  at `WORKER_MAX_ATTEMPTS` instead of running for ever. A job that keeps waiting fails after six
  hours of waits (or `maxWaits` waits without a time given) with what it was waiting for. Skipped jobs
  release their dedupe key. Leases, retries and waits use the database clock. The pass no longer
  waits for every job in flight when a claim or a write fails, counts the queue at most once a
  minute for its log line, and stops at the end of the shutdown grace. New indexes for the claim
  (type, status, priority, available_at, id) and for retention (status, updated_at).
- The worker looks at the queue every second or so while work runs, not only when a process
  finishes: a long process (a large plan, a long retention pass) no longer
  keeps other kinds of work from starting, and the periodic sweeps and the recovery of expired
  leases go on during long passes too.
- An HTML numeric entity that names no character (past U+10FFFF, a surrogate) or names NUL becomes
  U+FFFD instead of throwing: one such document used to roll back the whole batch of orders it came
  with, and its order was lost without `translation_failed`. Content that cannot be stored (NUL, half
  of a surrogate pair) is refused through the API with `422 content_invalid`, never `500`, and fails
  its order at once with `translation_failed`; the inbox of the subscriber keeps a cleaned copy of
  such a message so that it is not redelivered until the dead-letter queue.
- Each order of an `ORDER_INTAKE` batch is applied in a savepoint of its own: one that fails spends an
  attempt alone and the others are kept; at its last attempt a `translate_content` becomes a failed
  request with `translation_failed` and `notification_generated` is raised. A `request.uuid` inserted
  meanwhile by another transaction is answered as repeated (`ON CONFLICT DO NOTHING`) instead of
  aborting the batch. The batch goes through `ProcessQueueService` (`lockAlong`, `completeAlong`,
  `retryAlong`) instead of writing `process_queue` itself.
- An answer of the engine is kept only with one translation per item and none broken: a short or
  broken answer is asked again up to `BLOCK_BROKEN_RETRIES` times (new, 2), then the language fails
  with `translation_broken`. The assembly no longer fills a missing translation with an empty text.
- An engine that does not answer, hangs past `ENGINE_TIMEOUT_MS` (now a deadline for the whole call,
  not only an idle time), answers 401, 403, 404, 502, 503 or 504 no longer spends attempts: the job
  waits for it, every 5 seconds during `ENGINE_UNAVAILABLE_GRACE_MS` counted from the job's own first
  unanswered call, then every 30 seconds. It used to fail every language after about half an hour.
- `409 model_not_resident` fails the language with `model_not_resident` after
  `ENGINE_NOT_RESIDENT_LIMIT` answers in a row (new, 30) instead of waiting for ever; every wait keeps
  its reason in `details.waitReason`. A refusal the engine says cannot work again (`retryable: false`)
  fails the language at once with the code of the engine, whatever it is.
- The slots of the engine are shared by the worker replicas, `ENGINE_WORKER_REPLICAS` (new, 1): each
  worker sends at most its slots divided by them, and still runs twice that many blocks. The API is
  not counted, since its calls are urgent and the engine admits them ahead of every block. An
  immediate translation waits at most `ENGINE_URGENT_WAIT_MS` (new, 5000) for a slot of its process
  and then answers `503 engine_busy`.
- Every transaction that changes a request, its languages or its blocks locks the request first, so
  failing a language and canceling no longer deadlock. Failing or canceling withdraws the block and
  assembly jobs still queued (`CANCELED`, with the reason in `details.lastReason`).
- The assembly works out the result and its parts before writing anything; a result that does not fit
  in events fails its language at once with `content_too_large` instead of being retried.
- `operations.engine_call` is written `started` before each attempt, and an attempt writes its outcome
  only on a row still `started`: a call that ends after its request closed stays `failed`.
- An order of the outbox to another service that no queue takes is set aside (`ABANDONED`) after
  `OUTBOX_ORDER_MAX_AGE_MS` (new, one day) and `notification_generated` (`order_undeliverable`) is
  raised; the error of the library is matched by its whole sentence (it offers no error class).
### Changed
- `BLOCK_UNITS` defaults to 200 instead of 400. Measured in the engine, blocks of 100, 200 and 400
  segments translated as many words per second (566, 579 and 562 by median), and a block of 200 took
  half the time of one of 400 (6 to 7 s against 13 s) with a little less memory, so a slot frees up
  for another request twice as often and less is repeated after a crash.
- Documentation: a study of the efficiency of the engine (`studies/engine-efficiency`, in English
  and Spanish) with every measurement in a container like the production one, 8 cores and 3.5 GiB:
  slots × threads, tokens per batch, allocators, OpenMP waiting, memory per model, blocks, a long
  run, and the worker; the configuration pages give the values it supports. The benchmark is in
  `tools/engine-bench/`, with invented texts in five languages.
- The service assumes nothing about who calls it. Timed segments are described as what they
  are, pieces of text each tied to a span of time, and WebVTT and SubRip as the two common
  timed-text file formats of the result, not as subtitles of a medium; the guide "Translate
  subtitles" is now "Translate timed segments" (`guides/translate-timed-segments`). The class that
  writes those formats is `TimedTextFormats` (`src/modules/assembly/timed-text-formats.ts`), no
  longer `SubtitleFormats`. The studies describe the load test as translation next to another
  processor-heavy workload, and the time of a content as minutes for 7,200 words into four
  languages instead of minutes for an hour of video; every figure is the same. The examples of the
  keys command, the README, the trusted keys guide and the tests of message security use invented
  requesters (`example-requester`, `example-receiver.process_file`) instead of other services of
  the platform, and the comments of the engine and the queue no longer name the input of a
  particular requester. No wire name, field, enum value, environment variable or routing key
  changed.
- Statuses. A request ends `completed` only when every language is done; `partially_completed` (new)
  when some are done and some failed; `failed` always carries a `failure` (the code the languages
  share, or `targets_failed`). `translation_request_completed` carries `partial` and, when failed, the
  `failure`. Requests show `waiting_for` (new: `none`, `engine_capacity`, `engine_unavailable`). Blocks
  go `pending`, `translating` (new), `done`, `failed` (new) or `canceled` (new) and keep their rows,
  without their texts, as long as their request. A language is `assembling` from its last block done.
  Jobs of a translation that close without working say why in `details.closedReason`.
- Canceling a translation that has already ended changes nothing and keeps its results. Reading a
  result answers `410 result_canceled` for a canceled translation and `410 result_failed` for a failed
  language, instead of `result_expired` or `409`.
- A block job reads its own row, which holds the items the plan wrote, and never the content of its
  request.
- A list read by cursor is read by key and not counted: `pagination` leaves out `total` and
  `totalPages`.
- Retention deletes calls to the engine by `updated_at`, which is indexed, and reads the tables of the
  messaging library within the namespace of the service; the metrics read the figures of that namespace
  only.
- A migration adds `PARTIALLY_COMPLETED` to `RequestStatus`, `TRANSLATING`, `FAILED` and `CANCELED` to
  `BlockStatus`, the enum `WaitingFor` with `request.waiting_for`, `block.items` and the index
  `engine_call_updated_at_idx`. Nothing is dropped.
- Blocks run twice as many at once as the engine has slots (`WORKER_CONCURRENCY=0`); the calls
  still go to the engine only as many at a time as it has slots. With one block per slot, each slot
  waited while its block read and wrote the database: in production the engine translated one
  block at a time with its two slots, busy about a fifth of the time.
- The subscriber only records each order: it stores the message in the inbox, as before, and the
  order in `process_queue` as an `ORDER_INTAKE` job, the orders that arrive together with one
  insert, and then acknowledges. The worker applies them in batches of up to 100 in one
  transaction, cancellations first. Orders no longer pile up in RabbitMQ. A migration adds the job
  type.

### Changed

- Queue and database at bulk volumes, measured with 2 000, 20 000 and 100 000 rows in
  `process_queue` and a bulk of 2 000 orders against a fake engine (see
  [Queue and database performance](docs/en/guides/queue-performance.md)):
  - The fair share of the claim of a block walks the requests with blocks waiting along a new
    partial index `process_queue_block_request_idx` (`CONCURRENTLY`) and reads only the first
    blocks of each that can still fit in its cap: 2.9 / 17 / 125 ms become 1.7 / 3.8 / 7.3 ms at
    2 000 / 20 000 / 100 000 rows, with the same shares.
  - Every connection opens with `jit=off`: the planner priced the claims past `jit_above_cost` and
    PostgreSQL compiled them at every call. Not set behind PgBouncer (`pgbouncer=true`) or when the
    address sets `options`.
  - A pass of the worker stops asking for a kind of work that came back short within `refillMs`;
    each route names the kinds it feeds (`feeds`), which are asked for again as soon as one of its
    jobs ends.
  - The result of a job is written with one statement, without a transaction of its own.
  - `/v1/operations/queue` and the metrics count only the jobs that wait, run or failed, and reuse
    the counts for five seconds, as the transcription service does: a scrape no longer reads every
    finished job.
  - `process_queue`, `request`, `target`, `block`, `outbox_events` and `inbox_events` are analyzed
    after 2 % and vacuumed after 5 % of their rows change, so the statistics follow a bulk.
  - A worker claims every kind of work in one statement (`claimEach`: one `LATERAL` per kind, each
    up to its own room, `FOR UPDATE SKIP LOCKED`), and writes the results of the jobs that ended
    together in one statement (`saveMany`); a failed job is still written on its own, in the
    transaction that fails what it belongs to. As in the captioning service.
  - The outbox is claimed in one statement and the publications confirmed together are written
    together (`BatchedOutbox`), and the metric events of the bus are written in batches of up to
    500 a second (`BatchedMetricsSink`), instead of one statement and one commit each. As in the
    captioning service.
- Code layout: every `interface` and `type` lives in a declaration file
  (`src/types/<feature>/<name>.types.d.ts`, tests: `tests/support/types/<name>.types.d.ts`); zod schemas
  and constants that types derive from stay in their module (`src/shared/http/page-query.schema.ts`,
  `src/modules/auth/scopes.ts`). `npm run typecheck` also checks the declaration files without
  `skipLibCheck`. Nothing changes for callers.
- `fired_at` of every event, the key consumers order events by, is the clock of the database: the
  instant of the transaction that writes the change and its outbox rows, the same in the payload, its
  properties and the row of the outbox.
- The slots of the engine are shared fairly between requests: with S slots and N requests with
  blocks running or due, each runs at most `ceil(S / N)` calls in the engine (twice that many blocks),
  enforced in the claim of `TRANSLATION_BLOCK`; priority and age still decide the order, and every
  request of a priority gets its first block before any gets a second. `WORKER_BLOCKS_PER_REQUEST`
  (new, 0 = fair share) sets a fixed cap instead. Before, one large request could take every slot.
- The worker reads the slots of the engine (`/engine/v1/capacity`, every `ENGINE_CAPACITY_REFRESH_MS`)
  and never sends it more translations at once: blocks wait in the worker. `WORKER_CONCURRENCY` is
  `0` by default and follows the slots. An answer that the engine is full is no longer written to
  `engine_call` (logged once a minute).
- `operations.engine_call` keeps one row per translation of a block (`call_key`, `attempts`): a
  failed attempt leaves it `retrying` (new status), a later success `completed`, and it turns `failed`
  only when nothing will ask for it again. A migration adds the status and the two columns.
- While the engine does not answer (no connection, 502, 503, 504) for less than
  `ENGINE_UNAVAILABLE_GRACE_MS` (5 minutes), jobs wait without spending attempts and nothing is written.
- An immediate translation (`POST /v1/translate`) goes ahead of every block: it skips the
  queue of the worker and asks the engine with `X-Engine-Priority: urgent`; the engine gives it its
  next free slot, waiting up to `ENGINE_URGENT_WAIT_SECONDS` (30, engine setting) instead of refusing it.
- A request asked for through the API goes before every request that arrived as an order on the bus,
  whatever their priorities (`high`, `normal`, `low` still order each group). Work already running is
  not stopped: the next free slot goes to it.

### Added

- `GET /v1/openapi.json`, `/v1/openapi.yaml`, `/v1/asyncapi.json` and `/v1/asyncapi.yaml` serve the
  contracts of the service, the files kept in `docs/api`, to whoever has the scope `translations:read`.
  The OpenAPI document comes with the address of the deployment as its server. The image now
  carries `docs/api`; `CONTRACTS_DIR` says where the documents are read from.
- `ORDER_RETRY_QUEUE` and `ORDER_DEAD_LETTER_QUEUE` name the two helper queues of the
  subscriber; unset, they stay `<ORDER_QUEUE>.retry` and `<ORDER_QUEUE>.dead`. The dead-letter
  queue can be one queue shared with other services.

### Changed

- **Breaking:** `GET /v1/translations` answers HAL as @didactika/prisma-autoread writes it, `{ data,
  pagination, _links }`, instead of `{ items, next_cursor }`. A page is asked by number with
  `page` and `limit`, or by `cursor` with the `pagination.nextCursor` of the previous page;
  `pagination` adds `total` and `totalPages`, and the links are absolute under `PUBLIC_BASE_URL`.
- The log of the calls to the engine is the table `operations.engine_call` (it was
  `operations.webservice_log`), with the column `operation` (`translate`, `routes`, `capacity`,
  without the `engine.` prefix) and the status type `EngineCallStatus`. A migration
  renames them and keeps every row.
- `RETENTION_OUTBOUND_CALL_DAYS` is now `RETENTION_ENGINE_CALL_DAYS`.
- `GET /v1/operations/metrics` gives `engine_calls`, one entry per `operation`, instead of
  `outbound_calls` by `target`; the Prometheus lines are `service_engine_calls_last_hour`,
  `service_engine_calls_failed_last_hour` and `service_engine_call_average_ms`, labelled by
  `operation`.

### Removed

- The table `operations.deleted_record` and `RETENTION_DELETED_RECORD_DAYS`. The service never
  wrote a mark there: it mirrors nothing, so no late message can bring back something deleted.
  The migration refuses to run if the table holds a row. Take the variable out of your
  configuration; left there, it is ignored.

### Fixed

- A fact nobody listens to no longer holds the outbox back. The broker returns such a message
  and the publisher tried it again every five seconds, for ever and ahead of the messages never
  sent, so with enough of them nothing else left the service. It now counts as published. An
  order whose receiver has no queue yet still waits in the outbox and is sent again every
  `OUTBOX_ORDER_RETRY_MS` (one minute).

## [1.0.0] - 2026-12-12

First version.

### Added

- HTTP API v1: ask for a translation of loose texts, timed segments or a document (plain
  text, Markdown or HTML) into one or more languages; list by status or by `reference`;
  read its status, history and the state of each language; read the result of a language
  as JSON, WebVTT, SubRip, text or the document in its own format; cancel it; routes,
  languages, engine capacity, queue, metrics and health.
- `POST /v1/translate`: short loose texts translated at once, without storing anything.
- Orders `translate_content` and `cancel_translation` on the message bus, with the same body
  as the API, stored through an inbox so that a repeated delivery does nothing twice, and
  working in any order.
- Plan, blocks and one assembly per target language as jobs on a PostgreSQL queue: blocks
  of one source language run in parallel on any number of workers; a language that fails
  does not hold back the others.
- Several source languages in one content: each piece is translated from its own language
  by the best route; what is already in the target language is copied; a secondary language
  without route is left as it is and counted.
- Documents keep their format: Markdown markup, code, tables and link targets; HTML tags,
  entities, scripts and code; the lines of plain text.
- Translation engine in `engine/`: OPUS-MT models converted to CTranslate2 when the image
  is built, routes chosen by measured score, sentences joined before translating and shared
  back among segments by the attention of the model, broken translations retried, admission
  by memory and slots with `429` when full.
- A choice of translation models by configuration (`ENGINE_MODEL`): OPUS-MT by default,
  and NLLB-200 (600M and 1.3B) and M2M100 (418M and 1.2B) for any pair of the languages
  named in `ENGINE_LANGUAGES`; a routes file mixes models and gives each pair to the one
  with the best score.
- Events `translation_started`, `translation_completed` (one per language, in ordered parts
  above `EVENT_MAX_BYTES`, with the fingerprint of the whole), `translation_failed`,
  `translation_request_completed`, `translation_canceled` and `notification_generated`,
  written to an outbox in the same transaction as their change.
- Service keys kept as Argon2id fingerprints and rotated without restart; JWTs of a trusted
  issuer; scopes, with each requester seeing only its own translations; rate limits; audit;
  the content of a request forgotten once it ends.
- Docker images with a read-only root file system for the control plane and the engine,
  Docker Compose and Kubernetes manifests with network policies, OpenAPI and AsyncAPI
  contracts checked by the tests.
- Optional security of the messages, each part on its own: Ed25519 signatures of what the service publishes (`EVENT_SIGNING_KEY_FILE`), checks of what it takes (`EVENT_SIGNATURE_CHECK` `off`, `verify` or `require`, `EVENT_TRUSTED_KEYS_FILE`), sensitive fields sealed for their receiver with X25519 and AES-256-GCM (`EVENT_RECIPIENT_KEYS_FILE`, `EVENT_ENCRYPTION_KEY_FILE`, `EVENT_ENCRYPTION_CHECK`), and `keys --event-keys` to create the keys; TLS with `amqps://`.
