---
id: UC-007
name: cancelTranslation
title: Cancel a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancel a translation — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranslation/README.md) | [Analysis](../../../analysis/use-cases/cancelTranslation/README.md) | **Design** | [Implementation](../../../implementation/use-cases/cancelTranslation/README.md) | [Tests](../../../implementation/use-cases/cancelTranslation/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/cancelTranslation/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.cancel` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `RequestsService.cancel`, `cancelOrder`, `visible` | service | `src/modules/requests/requests.service.ts` |
| `OrderIntakeRunner` | job runner | `src/modules/requests/order-intake.runner.ts` |
| `RequestLedger.cancel`, `lock`, `endTargets` | ledger | `src/modules/requests/request-ledger.ts` |
| `ProcessQueueService.withdraw` | queue | `src/modules/queue/process-queue.service.ts` |
| `CancelTranslationOrderSchema` | schema | `src/modules/requests/request.schemas.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `DELETE /v1/translations/{uuid}` | uuid | `202` the request, canceled or as it ended | `400`, `401`, `403`, `404 not_found` (also a request of another requester with `translations:read_all`), `429` |
| `<namespace>.cancel_translation` | `uuid`, `fired_at`, `request.uuid` | `translation_canceled`, for a request canceled now or not known yet | acknowledged without effect: off schema, bad signature, repeated, request already ended |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | lock; update to `CANCELED` while being worked on, content erased; or insert `CANCELED` |
| `translation.target` | update the open ones to `CANCELED` |
| `translation.block` | update the open ones to `CANCELED`; items and translations erased |
| `translation.result` | delete |
| `operations.engine_call` | update the calls still open to `failed` |
| `operations.process_queue` | withdraw (`CANCELED`) the queued plan, blocks and assemblies |
| `operations.audit_log` | insert `cancel_translation` (HTTP) |
| `resilientmq.outbox_events` | insert `translation_canceled` |
