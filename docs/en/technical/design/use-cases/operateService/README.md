---
id: UC-009
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operate the service — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | [Analysis](../../../analysis/use-cases/operateService/README.md) | **Design** | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/operateService/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `OperationsController`, `OperationsService` | HTTP route, service | `src/modules/operations/` |
| `EngineInfoController.capacity` | HTTP route | `src/modules/requests/engine-info.controller.ts` |
| `ServiceWorker.saveResult`, `onIdle` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | job runner | `src/modules/worker/runners/retention.runner.ts` |
| `JobFailureNotice` | alerts | `src/modules/requests/job-failure-notice.ts` |
| `OutboxAbandonment` | alerts | `src/modules/events/outbox-abandonment.ts` |
| Counters of the engine (`Counters`, `/metrics`) | engine | `engine/translation_engine/engine.py`, `server.py` |

## Sequence

### What the operator reads

![What the operator reads](./sequence.svg)

### What the worker does on its own

![What the worker does on its own](./sequence-background.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200`, or `503` when the database does not answer |  |
| `GET /v1/operations/queue` |  | `200` jobs pending, processing, retrying and failed by type | `401`, `403`, `429` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON or Prometheus text | `401`, `403`, `429` |
| `GET /v1/operations/engine` |  | `200` capacity of the engine | `401`, `403`, `429`, `503 engine_unavailable` |
| Engine `GET /metrics` | engine token | `translation_engine_requests_total`, `items_total`, `characters_total`, `retranslated_total`, `broken_total`, `refused_full_total`, `compute_seconds_total`, `slots`, `slots_free` | `401` |
| `<namespace>.notification_generated` |  | `notification` (`kind`: `translation_job_failed`, `order_undeliverable`; `severity`, `details_version`, `details`) |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.process_queue` | read, insert `RETENTION_CLEANUP`, delete finished and failed jobs |
| `operations.engine_call`, `audit_log` | read, delete |
| `translation.request`, `result` | delete past retention; languages or requests failed by a failed job |
| `resilientmq.*` | read the metrics; delete past retention; set aside an order no queue takes |
