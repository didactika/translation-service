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
| `OrderSubscriberService.recordOf` | consumer | `src/modules/orders/order-subscriber.service.ts:152` | yes |
| `StorableInbox` | inbox | `src/modules/events/storable-inbox.ts:16` | yes |
| `MessageGuard.check` | security | `src/modules/events/security/message-guard.ts:71` | yes |
| `OrderIntake.accept` | recorder | `src/modules/orders/order-intake.ts:39` | yes |
| `OrderIntakeRunner.run` | runner | `src/modules/requests/order-intake.runner.ts:49` | yes |
| `OrderIntakeRunner.giveUp` | runner | `src/modules/requests/order-intake.runner.ts:111` | yes |
| `JobFailureNotice.record` | alerts | `src/modules/requests/job-failure-notice.ts:22` | yes |
| `TranslateContentOrderSchema` | schema | `src/modules/requests/request.schemas.ts:83` | yes |
| `RequestsService.submitOrder` | service | `src/modules/requests/requests.service.ts:80` | yes |
| `RequestsService.failOrder` | service | `src/modules/requests/requests.service.ts:94` | yes |
| `RequestsService.refuseOrder` | service | `src/modules/requests/requests.service.ts:330` | yes |
| `EventOutbox.record` | outbox | `src/modules/events/event-outbox.ts:38` | yes |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts:17` | yes |
| `OutboxSettlement` | relay | `src/modules/events/outbox-settlement.ts:27` | yes |
| `ContentParts.split` | events | `src/modules/assembly/content-parts.ts:50` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| stores a translate_content order as a request and queues its plan, once however often it arrives | S1, main flow, A1 | `tests/integration/orders.spec.ts:107` |
| keeps the first request of a request.uuid: a repeated or older order, delivered again or late, changes nothing | S2, A2 | `tests/integration/order-permutations.spec.ts:70` |
| cuts a result too large for one event into ordered parts that join back into the whole | S3, A3, RN-011 | `tests/integration/translations.spec.ts:308` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S4, A4, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| takes only an order signed by a key trusted for its type, unchanged, and acknowledges every other without retrying it | S5, E1, RN-017 | `tests/integration/order-signatures.spec.ts:81` |
| acknowledges and ignores an order that does not follow its schema | S6, E2 | `tests/integration/orders.spec.ts:157` |
| records once and acknowledges a message whose payload or id holds NUL or half of a surrogate pair, without ever putting it back | S7, E3 | `tests/integration/orders.spec.ts:171` |
| fails an order whose text cannot be stored at once, with translation_failed, and keeps the orders that came with it | S7, E3 | `tests/integration/orders.spec.ts:204` |
| fails an order over the limits and tells it with an event | S8, E5 | `tests/integration/orders.spec.ts:144` |
| applies each order of a batch in a savepoint of its own: one that fails spends an attempt alone and the others are kept | S9, E6 | `tests/integration/orders.spec.ts:220` |
| writes each order alone when the database refuses the batch it came in, so that one bad order never fails the others | E4 | `tests/integration/order-permutations.spec.ts:88` |
| gives up on an order that runs out of attempts inside a batch: its request fails and an alert is raised | S10, E7 | `tests/integration/orders.spec.ts:245` |
| answers as repeated a request.uuid another transaction is inserting, instead of aborting the batch | A2 | `tests/integration/orders.spec.ts:267` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | S11, step 8, RN-012 | `tests/integration/publisher.spec.ts:35` |
| counts a fact nobody listens to as published, instead of sending it again for ever | S11, A6 | `tests/integration/publisher.spec.ts:74` |
| describes every event the service publishes, as it publishes it | S12 | `tests/contract/asyncapi.spec.ts:118` |
| takes and refuses the same orders as the subscriber, field by field | S13 | `tests/contract/asyncapi.spec.ts:72` |
| needs request.uuid and the envelope in an order | E2 | `tests/unit/content.spec.ts:169` |
| records a copy without NUL or halves of surrogate pairs, and leaves a clean message as it came | E3 | `tests/unit/storable-inbox.spec.ts:22` |
| cancels a request whichever order arrives first | A5 | `tests/integration/orders.spec.ts:126` |
