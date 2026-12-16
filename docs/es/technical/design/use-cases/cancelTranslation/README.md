---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancelar una traducción — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranslation/README.md) | [Análisis](../../../analysis/use-cases/cancelTranslation/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/cancelTranslation/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranslation/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/cancelTranslation/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranslationsController.cancel` | ruta HTTP | `src/modules/requests/translations.controller.ts` |
| `RequestsService.cancel`, `cancelOrder`, `visible` | servicio | `src/modules/requests/requests.service.ts` |
| `OrderIntakeRunner` | ejecutor | `src/modules/requests/order-intake.runner.ts` |
| `RequestLedger.cancel`, `lock`, `endTargets` | registro | `src/modules/requests/request-ledger.ts` |
| `ProcessQueueService.withdraw` | cola | `src/modules/queue/process-queue.service.ts` |
| `CancelTranslationOrderSchema` | esquema | `src/modules/requests/request.schemas.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `DELETE /v1/translations/{uuid}` | uuid | `202` la solicitud, cancelada o tal como terminó | `400`, `401`, `403`, `404 not_found` (también una solicitud de otro solicitante con `translations:read_all`), `429` |
| `<namespace>.cancel_translation` | `uuid`, `fired_at`, `request.uuid` | `translation_canceled`, para una solicitud cancelada ahora o que aún no se conocía | se confirma sin efecto: fuera del esquema, firma incorrecta, repetida, solicitud ya terminada |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | bloquea; actualiza a `CANCELED` mientras está en curso y borra el contenido; o inserta `CANCELED` |
| `translation.target` | actualiza los abiertos a `CANCELED` |
| `translation.block` | actualiza los abiertos a `CANCELED`; borra los elementos y las traducciones |
| `translation.result` | borra |
| `operations.engine_call` | actualiza a `failed` las llamadas aún abiertas |
| `operations.process_queue` | retira (`CANCELED`) la planificación, los bloques y los montajes en cola |
| `operations.audit_log` | inserta `cancel_translation` (HTTP) |
| `resilientmq.outbox_events` | inserta `translation_canceled` |
