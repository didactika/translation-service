---
id: UC-009
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operar el servicio — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | [Análisis](../../../analysis/use-cases/operateService/README.md) | [Diseño](../../../design/use-cases/operateService/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/operateService/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `OperationsController` | controlador | `src/modules/operations/operations.controller.ts:10` | sí |
| `OperationsService` | servicio | `src/modules/operations/operations.service.ts:20` | sí |
| `EngineInfoController.capacity` | controlador | `src/modules/requests/engine-info.controller.ts:48` | sí |
| `ServiceWorker.saveResult` | worker | `src/modules/worker/service.worker.ts:140` | sí |
| `ServiceWorker.onIdle` | worker | `src/modules/worker/service.worker.ts:189` | sí |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts:18` | sí |
| `JobFailureNotice` | alertas | `src/modules/requests/job-failure-notice.ts:11` | sí |
| `OutboxAbandonment.abandon` | alertas | `src/modules/events/outbox-abandonment.ts:36` | sí |
| `ProcessQueueService` | cola | `src/modules/queue/process-queue.service.ts:25` | sí |
| Contadores del motor | motor | `engine/translation_engine/engine.py:18`, `engine/translation_engine/server.py:42` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine, and runs twice as many blocks as slots | S1, paso 4 | `tests/integration/translations.spec.ts:330` |
| removes what passed its retention, in every target | S2, paso 6, RN-009 | `tests/integration/worker.spec.ts:31` |
| fails the target language, closes the request and raises the alert when a block runs out of attempts | S3, A1, RN-013 | `tests/integration/worker.spec.ts:67` |
| fails the whole request when its plan runs out of attempts | S4, A1 | `tests/integration/worker.spec.ts:98` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | S5, A1 | `tests/integration/worker.spec.ts:111` |
| gives up on an order no queue takes once it is past OUTBOX_ORDER_MAX_AGE_MS, and raises an alert | S6, A2 | `tests/integration/publisher.spec.ts:95` |
| counts each identity apart across every route, failed authentications by address, refuses a blocked address before any credential, and never counts the health checks | S7, E2 | `tests/integration/rate-limits.spec.ts:34` |
| keeps an index on when each call to the engine last changed, for retention and metrics | S8, paso 3 | `tests/integration/request-lifecycle.spec.ts:132` |
| has every route of the service and no route the service lacks | S9 | `tests/contract/openapi.spec.ts:122` |
| la salud es pública y el resto del motor exige su token | E4 | `engine/tests/test_server.py:41` |
| Sin prueba automática del `503` de la salud ni de la capacidad del motor, ni de los contadores de traducciones rotas | E1, E3, A3 | — |
