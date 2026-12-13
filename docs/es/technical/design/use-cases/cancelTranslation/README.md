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
| `RequestsService.cancel`, `cancelOrder` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestLedger.cancel` | registro | `src/modules/requests/request-ledger.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `DELETE /v1/translations/{uuid}` | uuid | `202` la solicitud | `401`, `403`, `404` |
| `<namespace>.cancel_translation` | `uuid`, `fired_at`, `request.uuid` | `translation_canceled` | confirmada sin efecto: fuera de esquema, repetida |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | actualiza a `CANCELED` y borra el contenido |
| `translation.target` | actualiza los abiertos a `CANCELED` |
| `translation.block`, `result` | borra |
| `resilientmq.outbox_events` | inserta `translation_canceled` |
