---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancelar una traducción — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranslation/README.md) | [Análisis](../../../analysis/use-cases/cancelTranslation/README.md) | [Diseño](../../../design/use-cases/cancelTranslation/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/cancelTranslation/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/cancelTranslation/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranslationsController.cancel` | controlador | `src/modules/requests/translations.controller.ts:111` | sí |
| `RequestsService.cancel` | servicio | `src/modules/requests/requests.service.ts:110` | sí |
| `RequestsService.cancelOrder` | servicio | `src/modules/requests/requests.service.ts:124` | sí |
| `RequestLedger.cancel` | registro | `src/modules/requests/request-ledger.ts:232` | sí |
| `CancelTranslationOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:91` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the blocks that had not started | flujo principal | `tests/integration/translations.spec.ts:218` |
| cancels a request whichever order arrives first | RN-010, A2 | `tests/integration/orders.spec.ts:126` |
