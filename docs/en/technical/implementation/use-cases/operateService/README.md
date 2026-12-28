---
id: UC-009
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operate the service — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | [Analysis](../../../analysis/use-cases/operateService/README.md) | [Design](../../../design/use-cases/operateService/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Design: [README](../../../design/use-cases/operateService/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `OperationsController` | controller | `src/modules/operations/operations.controller.ts:10` | yes |
| `OperationsService` | service | `src/modules/operations/operations.service.ts:20` | yes |
| `EngineInfoController.capacity` | controller | `src/modules/requests/engine-info.controller.ts:48` | yes |
| `ServiceWorker.saveResult` | worker | `src/modules/worker/service.worker.ts:140` | yes |
| `ServiceWorker.onIdle` | worker | `src/modules/worker/service.worker.ts:189` | yes |
| `RetentionRunner` | runner | `src/modules/worker/runners/retention.runner.ts:18` | yes |
| `JobFailureNotice` | alerts | `src/modules/requests/job-failure-notice.ts:11` | yes |
| `OutboxAbandonment.abandon` | alerts | `src/modules/events/outbox-abandonment.ts:36` | yes |
| `ProcessQueueService` | queue | `src/modules/queue/process-queue.service.ts:25` | yes |
| Counters of the engine | engine | `engine/translation_engine/engine.py:18`, `engine/translation_engine/server.py:42` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine, and runs twice as many blocks as slots | S1, step 4 | `tests/integration/translations.spec.ts:330` |
| removes what passed its retention, in every target | S2, step 6, RN-009 | `tests/integration/worker.spec.ts:31` |
| fails the target language, closes the request and raises the alert when a block runs out of attempts | S3, A1, RN-013 | `tests/integration/worker.spec.ts:67` |
| fails the whole request when its plan runs out of attempts | S4, A1 | `tests/integration/worker.spec.ts:98` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | S5, A1 | `tests/integration/worker.spec.ts:111` |
| gives up on an order no queue takes once it is past OUTBOX_ORDER_MAX_AGE_MS, and raises an alert | S6, A2 | `tests/integration/publisher.spec.ts:95` |
| counts each identity apart across every route, failed authentications by address, refuses a blocked address before any credential, and never counts the health checks | S7, E2 | `tests/integration/rate-limits.spec.ts:34` |
| keeps an index on when each call to the engine last changed, for retention and metrics | S8, step 3 | `tests/integration/request-lifecycle.spec.ts:132` |
| has every route of the service and no route the service lacks | S9 | `tests/contract/openapi.spec.ts:122` |
| health is open and everything else of the engine needs its token | E4 | `engine/tests/test_server.py:41` |
| No automated test of `503` for health or for the engine capacity, nor of the counters of broken translations | E1, E3, A3 | — |
