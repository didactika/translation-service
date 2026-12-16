# Changelog

Every change that matters to whoever deploys or calls the service. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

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
  finishes: a long process (a medium being downloaded, a library being synchronised) no longer
  keeps other kinds of work from starting, and the periodic sweeps and the recovery of expired
  leases go on during long passes too. In production a stuck call left the transcription worker
  idle with thousands of plans waiting.

### Changed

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
