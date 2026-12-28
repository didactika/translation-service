---
id: UC-003
name: orderTranslation
title: Order a translation on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Order a translation on the bus — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranslation/README.md) | [Analysis](../../../analysis/use-cases/orderTranslation/README.md) | **Design** | [Implementation](../../../implementation/use-cases/orderTranslation/README.md) | [Tests](../../../implementation/use-cases/orderTranslation/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/orderTranslation/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `OrderSubscriberService`, `handlers`, `parse`, `recordOf` | consumer | `src/modules/orders/order-subscriber.service.ts` |
| `StorableInbox` | inbox | `src/modules/events/storable-inbox.ts` |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` |
| `TranslateContentOrderSchema`, `CancelTranslationOrderSchema` | schemas | `src/modules/requests/request.schemas.ts` |
| `OrderIntake` | recorder | `src/modules/orders/order-intake.ts` |
| `OrderIntakeRunner`, `JobFailureNotice` | job runner | `src/modules/requests/order-intake.runner.ts`, `job-failure-notice.ts` |
| `RequestsService.submitOrder`, `failOrder`, `cancelOrder` | service | `src/modules/requests/requests.service.ts` |
| `EventOutbox` | outbox | `src/modules/events/event-outbox.ts` |
| `EventPublisherService`, `SteadyEventPublisher`, `OutboxSettlement`, `OutboxAbandonment` | relay | `src/modules/events/` |
| `ContentParts` | events | `src/modules/assembly/content-parts.ts` |

## Sequence

### Recording an order

![Recording an order](./sequence.svg)

### Applying a batch

![Applying a batch](./sequence-apply.svg)

### The events

![The events](./sequence-events.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `<namespace>.translate_content` | `uuid`, `fired_at`, `request` (`uuid` required, `reference`, `priority`), `source_language`, `target_languages`, `content` | the events below | acknowledged without effect: off schema, bad signature, repeated; `translation_failed` for content over the limits or that cannot be stored |
| `<namespace>.translation_started` | `request`, `translation` (`source_language`, `target_languages`, `kind`, `units`) |  |  |
| `<namespace>.translation_completed` | `request`, `target` (`language`, `routes`, `copied`, `untranslated`, `review`, `item_count`, `sha256`, `bytes`, `part`, `content`), `metrics` (`duration_ms`) |  |  |
| `<namespace>.translation_failed` | `request`, `target_language` (for one language), `failure` (`reason_code`, `message`, `retryable`, `attempts`) |  |  |
| `<namespace>.translation_request_completed` | `request`, `status`, `partial`, `targets` (`language`, `status`, `reason_code`), `failure` |  |  |
| `<namespace>.notification_generated` | `notification` (`kind`: `translation_job_failed`, `order_undeliverable`; `severity`, `details_version`, `details`) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `resilientmq.inbox_events` | insert, by message id |
| `operations.process_queue` | insert `ORDER_INTAKE` (cancellations 1, new requests 10), then `COMPLETED`, `RETRYING` or `FAILED`; insert `TRANSLATION_PLAN` |
| `translation.request`, `translation.target` | insert `QUEUED` with its targets, or `FAILED` with its failure |
| `resilientmq.outbox_events` | insert, then sent and settled |
