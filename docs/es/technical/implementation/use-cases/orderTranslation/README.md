---
id: UC-003
name: orderTranslation
title: Pedir una traducción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Pedir una traducción por el bus — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranslation/README.md) | [Análisis](../../../analysis/use-cases/orderTranslation/README.md) | [Diseño](../../../design/use-cases/orderTranslation/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/orderTranslation/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/orderTranslation/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `OrderSubscriberService` | consumidor | `src/modules/orders/order-subscriber.service.ts:29` | sí |
| `OrderSubscriberService.handlers` | consumidor | `src/modules/orders/order-subscriber.service.ts:110` | sí |
| `OrderSubscriberService.recordOf` | consumidor | `src/modules/orders/order-subscriber.service.ts:152` | sí |
| `StorableInbox` | bandeja de entrada | `src/modules/events/storable-inbox.ts:16` | sí |
| `MessageGuard.check` | seguridad | `src/modules/events/security/message-guard.ts:71` | sí |
| `OrderIntake.accept` | anotación | `src/modules/orders/order-intake.ts:39` | sí |
| `OrderIntakeRunner.run` | ejecutor | `src/modules/requests/order-intake.runner.ts:49` | sí |
| `OrderIntakeRunner.giveUp` | ejecutor | `src/modules/requests/order-intake.runner.ts:111` | sí |
| `JobFailureNotice.record` | alertas | `src/modules/requests/job-failure-notice.ts:22` | sí |
| `TranslateContentOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:83` | sí |
| `RequestsService.submitOrder` | servicio | `src/modules/requests/requests.service.ts:80` | sí |
| `RequestsService.failOrder` | servicio | `src/modules/requests/requests.service.ts:94` | sí |
| `RequestsService.refuseOrder` | servicio | `src/modules/requests/requests.service.ts:330` | sí |
| `EventOutbox.record` | bandeja de salida | `src/modules/events/event-outbox.ts:38` | sí |
| `EventPublisherService` | reenvío | `src/modules/events/event-publisher.service.ts:17` | sí |
| `OutboxSettlement` | reenvío | `src/modules/events/outbox-settlement.ts:27` | sí |
| `ContentParts.split` | eventos | `src/modules/assembly/content-parts.ts:50` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| stores a translate_content order as a request and queues its plan, once however often it arrives | S1, flujo principal, A1 | `tests/integration/orders.spec.ts:107` |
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
| sends the facts of the outbox to the exchange with their routing key, once, signed | S11, paso 8, RN-012 | `tests/integration/publisher.spec.ts:35` |
| counts a fact nobody listens to as published, instead of sending it again for ever | S11, A6 | `tests/integration/publisher.spec.ts:74` |
| describes every event the service publishes, as it publishes it | S12 | `tests/contract/asyncapi.spec.ts:118` |
| takes and refuses the same orders as the subscriber, field by field | S13 | `tests/contract/asyncapi.spec.ts:72` |
| needs request.uuid and the envelope in an order | E2 | `tests/unit/content.spec.ts:169` |
| records a copy without NUL or halves of surrogate pairs, and leaves a clean message as it came | E3 | `tests/unit/storable-inbox.spec.ts:22` |
| cancela una solicitud llegue antes la orden que llegue | A5 | `tests/integration/orders.spec.ts:126` |
