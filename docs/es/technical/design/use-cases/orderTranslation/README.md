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
| `OrderSubscriberService`, `handlers`, `parse`, `recordOf` | consumidor | `src/modules/orders/order-subscriber.service.ts` |
| `StorableInbox` | bandeja de entrada | `src/modules/events/storable-inbox.ts` |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` |
| `TranslateContentOrderSchema`, `CancelTranslationOrderSchema` | esquemas | `src/modules/requests/request.schemas.ts` |
| `OrderIntake` | anotación | `src/modules/orders/order-intake.ts` |
| `OrderIntakeRunner`, `JobFailureNotice` | ejecutor | `src/modules/requests/order-intake.runner.ts`, `job-failure-notice.ts` |
| `RequestsService.submitOrder`, `failOrder`, `cancelOrder` | servicio | `src/modules/requests/requests.service.ts` |
| `EventOutbox` | bandeja de salida | `src/modules/events/event-outbox.ts` |
| `EventPublisherService`, `SteadyEventPublisher`, `OutboxSettlement`, `OutboxAbandonment` | reenvío | `src/modules/events/` |
| `ContentParts` | eventos | `src/modules/assembly/content-parts.ts` |

## Secuencia

### Anotación de una orden

![Anotación de una orden](./sequence.svg)

### Aplicación de un lote

![Aplicación de un lote](./sequence-apply.svg)

### Los eventos

![Los eventos](./sequence-events.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `<namespace>.translate_content` | `uuid`, `fired_at`, `request` (`uuid` obligatorio, `reference`, `priority`), `source_language`, `target_languages`, `content` | los eventos de abajo | se confirma sin efecto: fuera del esquema, firma incorrecta, repetida; `translation_failed` para un contenido que supera los límites o que no se puede guardar |
| `<namespace>.translation_started` | `request`, `translation` (`source_language`, `target_languages`, `kind`, `units`) |  |  |
| `<namespace>.translation_completed` | `request`, `target` (`language`, `routes`, `copied`, `untranslated`, `review`, `item_count`, `sha256`, `bytes`, `part`, `content`), `metrics` (`duration_ms`) |  |  |
| `<namespace>.translation_failed` | `request`, `target_language` (para un idioma), `failure` (`reason_code`, `message`, `retryable`, `attempts`) |  |  |
| `<namespace>.translation_request_completed` | `request`, `status`, `partial`, `targets` (`language`, `status`, `reason_code`), `failure` |  |  |
| `<namespace>.notification_generated` | `notification` (`kind`: `translation_job_failed`, `order_undeliverable`; `severity`, `details_version`, `details`) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `resilientmq.inbox_events` | inserta, por id de mensaje |
| `operations.process_queue` | inserta `ORDER_INTAKE` (cancelaciones 1, solicitudes nuevas 10) y después `COMPLETED`, `RETRYING` o `FAILED`; inserta `TRANSLATION_PLAN` |
| `translation.request`, `translation.target` | inserta `QUEUED` con sus destinos, o `FAILED` con su fallo |
| `resilientmq.outbox_events` | inserta, y después envía y liquida |
