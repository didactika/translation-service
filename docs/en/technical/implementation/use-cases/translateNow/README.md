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
| `ImmediateTranslationService.translate` | service | `src/modules/requests/immediate-translation.service.ts:35` | yes |
| `ImmediateTranslationSchema` | schema | `src/modules/requests/request.schemas.ts:96` | yes |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates loose texts at once, without storing anything | main flow, RN-014 | `tests/integration/translations.spec.ts:165` |
| answers every operation as the contract describes | contract | `tests/contract/openapi.spec.ts:51` |
| texts are translated one by one | main flow | `engine/tests/test_server.py:57` |
