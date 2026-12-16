---
id: UC-006
name: readResult
title: Read a translated result
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Read a translated result — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | [Analysis](../../../analysis/use-cases/readResult/README.md) | [Design](../../../design/use-cases/readResult/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Design: [README](../../../design/use-cases/readResult/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.result` | controller | `src/modules/requests/translations.controller.ts:47` | yes |
| `RequestsService.result` | service | `src/modules/requests/requests.service.ts:218` | yes |
| `TimedTextFormats` | formats | `src/modules/assembly/timed-text-formats.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| gives segments as WebVTT, SubRip and text | main flow | `tests/integration/translations.spec.ts:91` |
| answers 409 for a result not ready yet, 404 for a language not asked for and 410 for one past its retention | A1, A2, A3, RN-009 | `tests/integration/translations.spec.ts:284` |
