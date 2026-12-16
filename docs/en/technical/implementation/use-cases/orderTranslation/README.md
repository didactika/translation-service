---
id: UC-003
name: orderTranslation
title: Order a translation on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Order a translation on the bus — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranslation/README.md) | [Analysis](../../../analysis/use-cases/orderTranslation/README.md) | [Design](../../../design/use-cases/orderTranslation/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/orderTranslation/README.md#tests) |

Design: [README](../../../design/use-cases/orderTranslation/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts:29` | yes |
| `OrderSubscriberService.handlers` | consumer | `src/modules/orders/order-subscriber.service.ts:110` | yes |
| `RequestsService.submitOrder` | service | `src/modules/requests/requests.service.ts:80` | yes |
| `TranslateContentOrderSchema` | schema | `src/modules/requests/request.schemas.ts:83` | yes |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` | yes |
| `EventOutbox.record` | outbox | `src/modules/events/event-outbox.ts` | yes |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts` | yes |
| `ContentParts` | events | `src/modules/assembly/content-parts.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| stores a translate_content order as a request and queues its plan, once however often it arrives | main flow, RN-001 | `tests/integration/orders.spec.ts:107` |
| fails an order over the limits and tells it with an event | A2 | `tests/integration/orders.spec.ts:144` |
| acknowledges and ignores an order that does not follow its schema | A1 | `tests/integration/orders.spec.ts:157` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | RN-012 | `tests/integration/publisher.spec.ts:35` |
| cuts a result too large for one event into ordered parts that join back into the whole | RN-011 | `tests/integration/translations.spec.ts:296` |
| rejects an altered, unsigned or foreign message when signatures are required, and only the first two when verified | RN-017 | `tests/unit/message-security.spec.ts:46` |
| describes every event the service publishes, as it publishes it | contract | `tests/contract/asyncapi.spec.ts:118` |
