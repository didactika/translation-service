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
| `TranslationsController.result` | controller | `src/modules/requests/translations.controller.ts:94` | yes |
| `ResultQuerySchema` | schema | `src/modules/requests/request.schemas.ts:118` | yes |
| `RequestsService.result` | service | `src/modules/requests/requests.service.ts:218` | yes |
| `RequestsService.liveResult` | service | `src/modules/requests/requests.service.ts:452` | yes |
| `RequestViews.result` (gives `review`) | view | `src/modules/requests/request.views.ts:67` | yes |
| `TimedTextFormats` | formats | `src/modules/assembly/timed-text-formats.ts:7` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | S1, main flow | `tests/integration/translations.spec.ts:55` |
| gives segments as WebVTT, SubRip and text | S2, A1 | `tests/integration/translations.spec.ts:91` |
| translates a Markdown document and keeps its format | S3, A2 | `tests/integration/translations.spec.ts:150` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S4, A4, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| answers 409 for a result not ready yet, 404 for a language not asked for and 410 for one past its retention | S5, E3, E6, E7, RN-009 | `tests/integration/translations.spec.ts:284` |
| answers 410 for a result past its expiry at once, before the retention job deletes it | S6, E7 | `tests/integration/api-edges.spec.ts:342` |
