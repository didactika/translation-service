---
id: UC-003
name: orderTranslation
title: Pedir una traducción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Pedir una traducción por el bus — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranslation/README.md) | [Análisis](../../../analysis/use-cases/orderTranslation/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/orderTranslation/README.md) | [Pruebas](../../../implementation/use-cases/orderTranslation/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/orderTranslation/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `OrderSubscriberService` | consumidor | `src/modules/orders/order-subscriber.service.ts` |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` |
| `RequestsService.submitOrder` | servicio | `src/modules/requests/requests.service.ts` |
| `EventOutbox`, `EventPublisherService` | bandeja de salida, reenvío | `src/modules/events/` |
| `ContentParts` | eventos | `src/modules/assembly/content-parts.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `<namespace>.translate_content` | `uuid`, `fired_at`, `request` (`uuid` obligatorio), `source_language`, `target_languages`, `content` | los eventos siguientes | confirmada sin efecto: fuera de esquema, firma incorrecta, repetida |
| `<namespace>.translation_started` | `request`, `translation` (`source_language`, `target_languages`, `kind`, `units`) |  |  |
| `<namespace>.translation_completed` | `request`, `target` (idioma, parte, partes, contenido, sha256), `metrics` |  |  |
| `<namespace>.translation_failed` | `request`, `target_language` si falló un idioma, `failure` |  |  |
| `<namespace>.translation_request_completed` | `request`, `status`, `targets` (idioma, estado, `reason_code`) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `resilientmq.inbox_events` | inserta |
| `translation.request`, `target` | inserta |
| `resilientmq.outbox_events` | inserta y después envía |
| `operations.process_queue` | inserta `TRANSLATION_PLAN` |
