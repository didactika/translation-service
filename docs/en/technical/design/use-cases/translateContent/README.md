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
| `PlanRunner` | job runner | `src/modules/translation/plan.runner.ts` |
| `ContentUnitsBuilder`, `DocumentCodec`, `BlockPlanner` | domain | `src/modules/content/` |
| `BlockRunner`, `EngineOutcomes` | job runner | `src/modules/translation/block.runner.ts`, `engine-outcomes.ts` |
| `AssemblyRunner`, `ContentParts` | job runner, events | `src/modules/translation/assembly.runner.ts`, `src/modules/assembly/content-parts.ts` |
| `RequestLedger.failTarget`, `closeIfDone` | ledger | `src/modules/requests/request-ledger.ts` |
| `translation_engine` | engine | `engine/translation_engine/` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /engine/v1/routes` |  | every pair with its model and score, and the languages |  |
| `POST /engine/v1/translate` | `source`, `target`, `kind` (`texts` or `segments`), `items` | one text per item, the route, the number of broken translations and their positions (`broken_items`) | `400`, `422 pair_unsupported`, `422 translation_broken`, `429` full |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | update status, history; content erased at the end |
| `translation.target` | update status, routes, counts |
| `translation.block` | insert, update, delete at the end |
| `translation.result` | insert |
| `operations.process_queue` | insert and update jobs |
| `operations.engine_call` | insert one row per call |
| `resilientmq.outbox_events` | insert events |
