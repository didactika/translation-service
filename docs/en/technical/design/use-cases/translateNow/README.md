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
| `ImmediateTranslationSchema`, `NoQuerySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `ImmediateTranslationService.translate` | service | `src/modules/requests/immediate-translation.service.ts` |
| `EngineClient.translate` (urgent) | client | `src/modules/engine/engine.client.ts` |
| `TranslationEngine.translate`, `_translate_checked`, `looks_broken` | engine | `engine/translation_engine/engine.py`, `text.py` |
| `Slots.take` (urgent) | engine | `engine/translation_engine/admission.py` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/translate` | `source_language`, `target_language`, `texts` | `200` `source_language`, `target_language`, `texts` (one per text, in order; a text that stays broken as the model wrote it), `route` (`model`, `score`), `errors` (`[{index, code}]`) | `400`, `401`, `403`, `422 content_too_large`, `422 pair_unsupported`, `422 translation_broken` (every text broken), `429`, `503 engine_busy`, `503 engine_unavailable` |
| `POST /engine/v1/translate` (`X-Engine-Priority: urgent`) | `source`, `target`, `kind: texts`, `items`, `keep_broken: true` | `items`, `route`, `broken`, `broken_items` | `400 invalid_request`, `401`, `422 pair_unsupported`, `422 translation_broken`, `429 engine_full` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.engine_call` | one row for the call (`immediate:` key), `completed`, or `failed` when it fails; never the texts |
