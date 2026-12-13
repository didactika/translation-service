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
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts` |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` |
| `RequestsService.submitOrder` | service | `src/modules/requests/requests.service.ts` |
| `EventOutbox`, `EventPublisherService` | outbox, relay | `src/modules/events/` |
| `ContentParts` | events | `src/modules/assembly/content-parts.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `<namespace>.translate_content` | `uuid`, `fired_at`, `request` (`uuid` required), `source_language`, `target_languages`, `content` | the events below | acknowledged without effect: off schema, bad signature, repeated |
| `<namespace>.translation_started` | `request`, `translation` (`source_language`, `target_languages`, `kind`, `units`) |  |  |
| `<namespace>.translation_completed` | `request`, `target` (language, part, parts, content, sha256), `metrics` |  |  |
| `<namespace>.translation_failed` | `request`, `target_language` when one language failed, `failure` |  |  |
| `<namespace>.translation_request_completed` | `request`, `status`, `targets` (language, status, `reason_code`) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `resilientmq.inbox_events` | insert |
| `translation.request`, `target` | insert |
| `resilientmq.outbox_events` | insert, then sent |
| `operations.process_queue` | insert `TRANSLATION_PLAN` |
