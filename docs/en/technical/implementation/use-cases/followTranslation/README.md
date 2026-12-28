---
id: UC-005
name: followTranslation
title: Follow translations
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Follow translations — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranslation/README.md) | [Analysis](../../../analysis/use-cases/followTranslation/README.md) | [Design](../../../design/use-cases/followTranslation/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/followTranslation/README.md#tests) |

Design: [README](../../../design/use-cases/followTranslation/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.get` | controller | `src/modules/requests/translations.controller.ts:77` | yes |
| `TranslationsController.list` | controller | `src/modules/requests/translations.controller.ts:63` | yes |
| `RequestsService.get` | service | `src/modules/requests/requests.service.ts:162` | yes |
| `RequestsService.list` | service | `src/modules/requests/requests.service.ts:177` | yes |
| `RequestsService.visible` | service | `src/modules/requests/requests.service.ts:461` | yes |
| `TranslationListQuerySchema` | schema | `src/modules/requests/request.schemas.ts:103` | yes |
| `RequestViews.translation` | view | `src/modules/requests/request.views.ts:17` | yes |
| `RequestViews.target` (gives `review`) | view | `src/modules/requests/request.views.ts:44` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| says what an open request waits for, and reads a list by cursor without counting it | S1, main flow | `tests/integration/request-lifecycle.spec.ts:118` |
| lists by status and by reference, page by page, and shows each requester only its own | S2, E3, RN-008, A1 | `tests/integration/translations.spec.ts:270` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S3, A2, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| refuses with 400 a page, a limit, a filter or a cursor outside the contract, and a cursor it did not write | S4, E4 | `tests/integration/api-edges.spec.ts:145` |
| keeps the HAL shape on every page, past the end and read by cursor | S5 | `tests/integration/api-edges.spec.ts:168` |
| writes and reads cursors and refuses foreign ones | S6, E4 | `tests/unit/shared.spec.ts:35` |
| refuses with 400 a query parameter the route does not take | S7, E2 | `tests/integration/api-edges.spec.ts:128` |
| answers every operation as the contract describes | S8 | `tests/contract/openapi.spec.ts:51` |
| gives an empty request.reference back unchanged, in the API and in every event | step 3 | `tests/integration/api-edges.spec.ts:354` |
| answers 401 without a valid credential and 403 without the scope of the route | E1 | `tests/integration/api-edges.spec.ts:194`, `tests/integration/rate-limits.spec.ts:34` |
