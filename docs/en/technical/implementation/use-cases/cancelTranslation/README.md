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
| `RequestLedger.endTargets` | ledger | `src/modules/requests/request-ledger.ts:268` | yes |
| `RequestLedger.close` | ledger | `src/modules/requests/request-ledger.ts:290` | yes |
| `ProcessQueueService.withdraw` | queue | `src/modules/queue/process-queue.service.ts:605` | yes |
| `CancelTranslationOrderSchema` | schema | `src/modules/requests/request.schemas.ts:91` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the blocks that had not started | S1, main flow | `tests/integration/translations.spec.ts:230` |
| leaves an ended translation as it is when it is canceled, results included | S2, A2, RN-021 | `tests/integration/api-edges.spec.ts:328` |
| leaves a translation that has already completed as it is when it is canceled, results included | S2, A2 | `tests/integration/request-lifecycle.spec.ts:69` |
| cancels a request whichever order arrives first | S3, A1, A3, RN-010 | `tests/integration/orders.spec.ts:126` |
| ends canceled, with one translation_canceled and no work left, whatever the order and the fired_at of a cancellation and two requests | S4, A3 | `tests/integration/order-permutations.spec.ts:40` |
| changes nothing when a cancellation arrives after its translation ended, however old or new its fired_at | S5, A2 | `tests/integration/order-permutations.spec.ts:98` |
| cancels once however many cancellations arrive at once, and withdraws every queued job, the plan included | S6, A4 | `tests/integration/api-edges.spec.ts:289` |
| drops the answer of a block that was being translated when its request was canceled | S7, step 6 | `tests/integration/api-edges.spec.ts:302` |
| refuses a request.uuid another requester used, and the cancellation of a request of another, even to one that may read every request | S8, E3 | `tests/integration/api-edges.spec.ts:252` |
| releases the dedupe key of skipped work, so the same work can be queued again | step 4 | `tests/integration/queue-leases.spec.ts:67` |
| answers 401 without a valid credential and 403 without the scope of the route | E1 | `tests/integration/api-edges.spec.ts:194` |
| refuses with 400 a query parameter the route does not take | E2 | `tests/integration/api-edges.spec.ts:128` |
| takes and refuses the same orders as the subscriber, field by field | E4 | `tests/contract/asyncapi.spec.ts:72` |
