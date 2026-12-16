---
id: UC-007
name: cancelTranslation
title: Cancel a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancel a translation — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranslation/README.md) | [Analysis](../../../analysis/use-cases/cancelTranslation/README.md) | [Design](../../../design/use-cases/cancelTranslation/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/cancelTranslation/README.md#tests) |

Design: [README](../../../design/use-cases/cancelTranslation/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.cancel` | controller | `src/modules/requests/translations.controller.ts:111` | yes |
| `RequestsService.cancel` | service | `src/modules/requests/requests.service.ts:110` | yes |
| `RequestsService.cancelOrder` | service | `src/modules/requests/requests.service.ts:124` | yes |
| `RequestLedger.cancel` | ledger | `src/modules/requests/request-ledger.ts:232` | yes |
| `CancelTranslationOrderSchema` | schema | `src/modules/requests/request.schemas.ts:91` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the blocks that had not started | main flow | `tests/integration/translations.spec.ts:218` |
| cancels a request whichever order arrives first | RN-010, A2 | `tests/integration/orders.spec.ts:126` |
