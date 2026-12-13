---
id: UC-001
name: translateNow
title: Translate short texts at once
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Translate short texts at once — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateNow/README.md) | [Analysis](../../../analysis/use-cases/translateNow/README.md) | **Design** | [Implementation](../../../implementation/use-cases/translateNow/README.md) | [Tests](../../../implementation/use-cases/translateNow/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/translateNow/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.translate` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `ImmediateTranslationService` | service | `src/modules/requests/immediate-translation.service.ts` |
| `EngineClient.translate` | client | `src/modules/engine/engine.client.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/translate` | `source_language`, `target_language`, `texts` | `200` `texts`, `route` | `400`, `401`, `403`, `422 content_too_large`, `422 pair_unsupported`, `503 engine_busy`, `503 engine_unavailable` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.webservice_log` | insert the call to the engine |
