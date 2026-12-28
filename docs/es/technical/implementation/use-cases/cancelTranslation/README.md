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
| `RequestLedger.endTargets` | registro | `src/modules/requests/request-ledger.ts:268` | sí |
| `RequestLedger.close` | registro | `src/modules/requests/request-ledger.ts:290` | sí |
| `ProcessQueueService.withdraw` | cola | `src/modules/queue/process-queue.service.ts:605` | sí |
| `CancelTranslationOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:91` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the blocks that had not started | S1, flujo principal | `tests/integration/translations.spec.ts:230` |
| leaves an ended translation as it is when it is canceled, results included | S2, A2, RN-021 | `tests/integration/api-edges.spec.ts:328` |
| leaves a translation that has already completed as it is when it is canceled, results included | S2, A2 | `tests/integration/request-lifecycle.spec.ts:69` |
| cancels a request whichever order arrives first | S3, A1, A3, RN-010 | `tests/integration/orders.spec.ts:126` |
| ends canceled, with one translation_canceled and no work left, whatever the order and the fired_at of a cancellation and two requests | S4, A3 | `tests/integration/order-permutations.spec.ts:40` |
| changes nothing when a cancellation arrives after its translation ended, however old or new its fired_at | S5, A2 | `tests/integration/order-permutations.spec.ts:98` |
| cancels once however many cancellations arrive at once, and withdraws every queued job, the plan included | S6, A4 | `tests/integration/api-edges.spec.ts:289` |
| drops the answer of a block that was being translated when its request was canceled | S7, paso 6 | `tests/integration/api-edges.spec.ts:302` |
| refuses a request.uuid another requester used, and the cancellation of a request of another, even to one that may read every request | S8, E3 | `tests/integration/api-edges.spec.ts:252` |
| releases the dedupe key of skipped work, so the same work can be queued again | paso 4 | `tests/integration/queue-leases.spec.ts:67` |
| responde 401 sin una credencial válida y 403 sin el permiso de la ruta | E1 | `tests/integration/api-edges.spec.ts:194` |
| rechaza con 400 un parámetro de consulta que la ruta no admite | E2 | `tests/integration/api-edges.spec.ts:128` |
| admite y rechaza las mismas órdenes que el subscriber, campo a campo | E4 | `tests/contract/asyncapi.spec.ts:72` |
