---
id: DES
status: draft
origin: code
sourceOfTruth: code
---

# Design

## Architecture

The service has two halves. The **control plane**, in TypeScript with NestJS and Fastify, receives the requests, keeps the queue of work in PostgreSQL and publishes the events. The **translation engine**, in Python, is the only part that touches models. The two talk over HTTP through an internal interface, `engine/v1`, protected by a shared token.

The control plane is one image that runs as separate processes. Each one loads only the modules it uses and validates only the variables it reads:

| Process | Entry point | What it does |
| --- | --- | --- |
| `api` | `src/main.api.ts` | Serves the HTTP API: asks for, follows, reads and cancels translations; translates short texts at once; routes, languages and operations routes. |
| `subscriber` | `src/main.subscriber.ts` | Consumes the orders of the bus and records them for the worker as `ORDER_INTAKE` jobs. |
| `worker` | `src/main.worker.ts` | Runs the jobs of the queue: orders, plans, blocks, assemblies and retention. |
| `publisher` | `src/main.publisher.ts` | Sends the events saved in the outbox to the bus. |
| `keys` | `src/main.keys.ts` | Creates keys, prints them and exits. |

Three traits shape the design. First, the work of a request is **split into jobs** kept in the database: one plan, one job per block of each language and one assembly per language, so a crash repeats one block, the blocks run in parallel on every free slot, and a language that fails does not hold back the others. Second, **events are saved in the transaction of their change** (the outbox) and sent later, so an event never announces a change that was rolled back and a broken bus loses nothing. Third, **the engine admits work by slots and a memory budget** and answers `429` when full, so the control plane waits instead of the engine running out of memory.

The code is organised by feature under `src/modules`, and every `interface` and `type` lives in a declaration file `src/types/<feature>/<name>.types.d.ts` (tests: `tests/support/types/`); runtime values such as zod schemas and constants stay in their module, and the types refer to them with `import type`.

| Module | Responsibility |
| --- | --- |
| `auth`, `audit` | Service keys and tokens with scopes; who did what, and every refusal. |
| `requests` | Asking for, canceling and reading translations; `RequestLedger` moves a request or a language between statuses; `ImmediateTranslationService` translates short texts at once; `RequestViews` writes what the API shows, `review` included; `OrderIntakeRunner` applies the recorded orders. |
| `orders` | The subscriber of the orders and `OrderIntake`, which records them for the worker. |
| `content` | `ContentUnitsBuilder` turns any content into pieces in their language and back; `DocumentCodec` takes plain text, Markdown and HTML apart and puts them back, finding their markup with hand-written scanners that run in linear time whatever the document holds; `BlockPlanner` cuts pieces into blocks of one source language. |
| `assembly` | `ContentParts` fingerprints results and cuts them into parts; `TimedTextFormats` writes WebVTT, SubRip and text. |
| `engine` | `EngineClient`, the client of `engine/v1`; every call logged. |
| `translation` | The runners of the jobs of a request; `BlockRunner` keeps an answer of the engine only with one translation per item and writes the positions the engine reports broken; `AssemblyRunner` turns them into the `review` of the language; `EngineOutcomes` decides whether a failed call means wait, retry or fail. |
| `events` | Outbox, publisher and signatures. |
| `queue`, `worker` | The job queue in PostgreSQL and the worker that routes each type to its runner. |
| `operations` | Health, queue and metrics. |
| `contracts` | Serves the OpenAPI and AsyncAPI documents of the deployment. |
| `extensions` | API modules a deployment adds and names in `EXTENSION_MODULES`. The service ships none. |

The engine, in `engine/translation_engine`, has these parts:

| Part | What it does |
| --- | --- |
| `config` | Reads the variables of the engine once and checks them. |
| `library`, `catalogue` | The built-in models (OPUS-MT, NLLB-200 600M and 1.3B, M2M100 418M and 1.2B, and a model without weights for tests) and, for each pair, the route with the best score, from the library or from `ROUTES_FILE`. |
| `models` | One adapter per family: `opus_mt` (CTranslate2 int8), `multilingual` (NLLB-200 and M2M100), `fake`; `weights` fetches weights at an exact revision. |
| `sentences`, `text` | Join segments into sentences, cut long texts, share each translation back among its segments, and spot broken translations (`looks_broken`, `repeats_itself`), a repetition the source already has excepted. |
| `capacity`, `admission` | Plan slots, threads and batch within `ENGINE_MEMORY_SHARE`, and refuse work when full. |
| `engine`, `server` | Translate a call in one batch, translating again what looks broken and leaving empty, with its position in `broken_items`, what stays broken; fail the call only when every text is broken; the routes of `engine/v1` and the counters of `/metrics`. |

## Design classes

![Design classes](./class-diagram.svg)

![Design classes: orders](./class-diagram-orders.svg)

![Design classes: operations and contracts](./class-diagram-operations.svg)

![Design classes: translation](./class-diagram-translation.svg)

![Design classes: worker](./class-diagram-worker.svg)

![Design classes: events](./class-diagram-events.svg)

![Design classes: translation engine](./class-diagram-engine.svg)

## Components

![Components](./components/components.svg)

## Deployment

![Deployment](./deployment/deployment.svg)

The same images run with Docker Compose (`etc/compose/docker-compose.yaml`) and with Kubernetes (`etc/kubernetes/base`). In Kubernetes each process has its deployment, the engine keeps its models in a volume claim, a job applies the migrations and a network policy keeps the engine reachable only from the control plane.

## Data model

![Data model](./data-model/data-model.svg)

![Data model: supporting tables](./data-model/data-model-supporting.svg)

| Schema | Table | Keeps | Until |
| --- | --- | --- | --- |
| `translation` | `request` | Each request: who asked, how it arrived, its `reference` and priority, the main language, the kind and the content, counts, the status, what it waits for (`waiting_for`), the history, and the failure. | `RETENTION_REQUEST_DAYS` after it ended; its content is erased as soon as it ends |
| `translation` | `target` | Each target language: status, routes used, blocks in all and done, what was copied or left, `review` (the pieces left broken, written when it is assembled), failure. | With its request |
| `translation` | `block` | Each block: its source language, the positions of its pieces, the items it sends, its status and, once done, its translations, the positions left `broken` and its route. | With its request; its items and translations are erased when its language ends |
| `translation` | `result` | The content in one language, with its fingerprint, size, routes and compute time. | `RESULT_RETENTION_HOURS` after it was done, or a cancellation |
| `operations` | `process_queue` | The jobs `ORDER_INTAKE`, `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` and `RETENTION_CLEANUP` with their status, attempts, availability and lease. | `RETENTION_FINISHED_JOB_DAYS` or `RETENTION_FAILED_JOB_DAYS` |
| `operations` | `engine_call` | Every call to the engine: route, result and `durationMs`, never the content. | `RETENTION_ENGINE_CALL_DAYS` |
| `operations` | `audit_log` | Who asked for or canceled what, and every refusal. Never content, never a credential. | `RETENTION_AUDIT_DAYS` |
| `resilientmq` | `inbox_events`, `outbox_events`, `metric_events` | Orders received, events to publish and metrics of the messaging library. | `RETENTION_MESSAGE_DAYS`, `RETENTION_METRIC_DAYS` |

Only the table of applied migrations, `_prisma_migrations`, lives in `public`. Targets, blocks and results reference their request with `ON DELETE CASCADE`. The columns `block.broken` and `target.review` (`jsonb`, `NOT NULL`, default `[]`) were added by the migration `20261217100000_review_of_broken_units`, which only adds columns. Every move of status is a conditional `UPDATE` that appends to the history in the same statement. The fingerprint of a result is computed on its canonical JSON, because PostgreSQL reorders the keys of a `jsonb`.

## Use-case realizations

| ID | Use case | Sequence |
| --- | --- | --- |
| UC-001 | [Translate short texts at once](./use-cases/translateNow/README.md) | [sequence](./use-cases/translateNow/sequence.svg) |
| UC-002 | [Ask for a translation](./use-cases/requestTranslation/README.md) | [sequence](./use-cases/requestTranslation/sequence.svg), [storing](./use-cases/requestTranslation/sequence-store.svg) |
| UC-003 | [Order a translation on the bus](./use-cases/orderTranslation/README.md) | [sequence](./use-cases/orderTranslation/sequence.svg), [applying](./use-cases/orderTranslation/sequence-apply.svg), [events](./use-cases/orderTranslation/sequence-events.svg) |
| UC-004 | [Translate content](./use-cases/translateContent/README.md) | [sequence](./use-cases/translateContent/sequence.svg), [blocks](./use-cases/translateContent/sequence-blocks.svg), [assembly](./use-cases/translateContent/sequence-assembly.svg) |
| UC-005 | [Follow translations](./use-cases/followTranslation/README.md) | [sequence](./use-cases/followTranslation/sequence.svg) |
| UC-006 | [Read a translated result](./use-cases/readResult/README.md) | [sequence](./use-cases/readResult/sequence.svg) |
| UC-007 | [Cancel a translation](./use-cases/cancelTranslation/README.md) | [sequence](./use-cases/cancelTranslation/sequence.svg) |
| UC-008 | [List the routes and languages](./use-cases/listRoutes/README.md) | [sequence](./use-cases/listRoutes/sequence.svg) |
| UC-009 | [Operate the service](./use-cases/operateService/README.md) | [sequence](./use-cases/operateService/sequence.svg), [background](./use-cases/operateService/sequence-background.svg) |
| UC-010 | [Create keys](./use-cases/createKeys/README.md) | [sequence](./use-cases/createKeys/sequence.svg) |
| UC-011 | [Read the contracts](./use-cases/readContracts/README.md) | [sequence](./use-cases/readContracts/sequence.svg) |
