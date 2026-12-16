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
| `RequestsService.submitOrder` | servicio | `src/modules/requests/requests.service.ts:80` | sí |
| `TranslateContentOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:83` | sí |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` | sí |
| `EventOutbox.record` | bandeja de salida | `src/modules/events/event-outbox.ts` | sí |
| `EventPublisherService` | reenvío | `src/modules/events/event-publisher.service.ts` | sí |
| `ContentParts` | eventos | `src/modules/assembly/content-parts.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| stores a translate_content order as a request and queues its plan, once however often it arrives | flujo principal, RN-001 | `tests/integration/orders.spec.ts:107` |
| fails an order over the limits and tells it with an event | A2 | `tests/integration/orders.spec.ts:144` |
| acknowledges and ignores an order that does not follow its schema | A1 | `tests/integration/orders.spec.ts:157` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | RN-012 | `tests/integration/publisher.spec.ts:35` |
| cuts a result too large for one event into ordered parts that join back into the whole | RN-011 | `tests/integration/translations.spec.ts:296` |
| rejects an altered, unsigned or foreign message when signatures are required, and only the first two when verified | RN-017 | `tests/unit/message-security.spec.ts:46` |
| describes every event the service publishes, as it publishes it | contrato | `tests/contract/asyncapi.spec.ts:118` |
