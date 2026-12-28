---
id: UC-004
name: translateContent
title: Translate content
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Translate content — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateContent/README.md) | [Analysis](../../../analysis/use-cases/translateContent/README.md) | **Design** | [Implementation](../../../implementation/use-cases/translateContent/README.md) | [Tests](../../../implementation/use-cases/translateContent/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/translateContent/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `ServiceWorker`, `BlockFairShare.condition` | worker | `src/modules/worker/service.worker.ts`, `block-fair-share.ts` |
| `PlanRunner` | job runner | `src/modules/translation/plan.runner.ts` |
| `ContentUnitsBuilder`, `DocumentCodec`, `BlockPlanner` | domain | `src/modules/content/` |
| `BlockRunner`, `problemOf`, `brokenOf` | job runner | `src/modules/translation/block.runner.ts` |
| `EngineOutcomes.judge` | domain | `src/modules/translation/engine-outcomes.ts` |
| `AssemblyRunner` | job runner | `src/modules/translation/assembly.runner.ts` |
| `ContentParts` | events | `src/modules/assembly/content-parts.ts` |
| `RequestLedger.lock`, `move`, `waiting`, `fail`, `failTarget`, `endTargets`, `closeIfDone` | ledger | `src/modules/requests/request-ledger.ts` |
| `EngineClient.routes`, `translate` | client | `src/modules/engine/engine.client.ts` |
| `TranslationEngine.translate`, `_translate_checked` | engine | `engine/translation_engine/engine.py` |
| `looks_broken`, `repeats_itself`, `split_long`, `distribute` | engine | `engine/translation_engine/text.py` |
| `sentences`, `catalogue`, `models`, `capacity`, `admission`, `server` | engine | `engine/translation_engine/` |

## Sequence

### The plan

![The plan](./sequence.svg)

### The blocks

![The blocks](./sequence-blocks.svg)

### The assembly

![The assembly](./sequence-assembly.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /engine/v1/routes` |  | `routes` (`source`, `target`, `model`, `score`), `languages` | `401`; no answer or `5xx` |
| `POST /engine/v1/translate` | `source`, `target`, `kind` (`segments` or `texts`), `items` | `items` (one translation per item), `route` (`model`, `score`), `broken` and `broken_items` (positions left empty, or as they were when one short word) | `400 invalid_request`, `401`, `409 model_not_resident`, `422 pair_unsupported`, `422 translation_broken` (every text broken), `429 engine_full`, `5xx` |
| `<namespace>.translation_started`, `translation_completed` (with `target.review`), `translation_failed`, `translation_request_completed`, `notification_generated` | see [UC-003](../orderTranslation/README.md) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | update status, `waiting_for`, `started_at`, history; content erased when it closes |
| `translation.target` | update status, routes, counts, blocks done; `review` when it is assembled; failure |
| `translation.block` | insert with `units` and `items`; update `TRANSLATING`, `PENDING`, `DONE` with `translations`, `broken` and `route`; `FAILED` or `CANCELED` when its language ends; items and translations erased then |
| `translation.result` | insert with content, fingerprint, routes and `expires_at` |
| `operations.process_queue` | insert and update `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY`; withdraw those of a language that ended |
| `operations.engine_call` | one row per call: `started`, then `completed`, `retrying` or `failed` |
| `resilientmq.outbox_events` | insert events |
