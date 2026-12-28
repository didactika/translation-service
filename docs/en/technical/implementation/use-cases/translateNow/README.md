---
id: UC-001
name: translateNow
title: Translate short texts at once
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Translate short texts at once — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateNow/README.md) | [Analysis](../../../analysis/use-cases/translateNow/README.md) | [Design](../../../design/use-cases/translateNow/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/translateNow/README.md#tests) |

Design: [README](../../../design/use-cases/translateNow/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.translate` | controller | `src/modules/requests/translations.controller.ts:131` | yes |
| `ImmediateTranslationSchema` | schema | `src/modules/requests/request.schemas.ts:96` | yes |
| `ImmediateTranslationService.translate` | service | `src/modules/requests/immediate-translation.service.ts:37` | yes |
| `EngineClient.translate` | client | `src/modules/engine/engine.client.ts:112` | yes |
| `EngineCallKeys.immediate` | client | `src/modules/engine/engine-call-keys.ts:28` | yes |
| `TranslationEngine.translate` | engine | `engine/translation_engine/engine.py:54` | yes |
| `TranslationEngine._translate_checked` | engine | `engine/translation_engine/engine.py:103` | yes |
| `looks_broken` | engine | `engine/translation_engine/text.py:55` | yes |
| `Slots.take` (urgent) | engine | `engine/translation_engine/admission.py:36` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates loose texts at once, without storing anything | S1, main flow, A1, E3, E4, E6 | `tests/integration/translations.spec.ts:165` |
| answers 401 without a valid credential and 403 without the scope of the route | S2, E1 | `tests/integration/api-edges.spec.ts:194` |
| refuses with 400 every body that does not follow the schema, and stores nothing | S3, E2 | `tests/integration/api-edges.spec.ts:60` |
| refuses with 400 a query parameter the route does not take | S3, E2 | `tests/integration/api-edges.spec.ts:128` |
| divides the slots among the worker replicas, and never in the API, whose calls are urgent | S4, step 3 | `tests/integration/engine-answers.spec.ts:239` |
| an urgent request waits and gets the next free slot before anyone else | S5, step 3 | `engine/tests/test_admission.py:19` |
| an urgent request gives up when no slot frees in time | S5, E4 | `engine/tests/test_admission.py:50` |
| a text that stays broken is left empty and its position returned | S6, A2, RN-025 | `engine/tests/test_server.py:100` |
| a call whose every text is broken fails, unless the caller keeps broken texts | RN-025 | `engine/tests/test_server.py:123`, `:138` |
| a caller that keeps broken texts gets what the model wrote and their positions | S6, A2 | `engine/tests/test_server.py:129` |
| answers a text translated broken as the model wrote it, named in errors, even when every text is broken | S6, S7, A2, A3 | `tests/integration/translations.spec.ts:186` |
| No automated test of `/v1/translate` with the engine away | E5 | — |
