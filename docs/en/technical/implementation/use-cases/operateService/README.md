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
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:57` | yes |
| `RetentionRunner` | runner | `src/modules/worker/runners/retention.runner.ts:18` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| removes what passed its retention, in every target | main flow, RN-009 | `tests/integration/worker.spec.ts:31` |
| fails the target language, closes the request and raises the alert when a block runs out of attempts | RN-013 | `tests/integration/worker.spec.ts:67` |
| fails the whole request when its plan runs out of attempts | RN-013 | `tests/integration/worker.spec.ts:98` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-013 | `tests/integration/worker.spec.ts:111` |
| has every route of the service and no route the service lacks | contract | `tests/contract/openapi.spec.ts:122` |
