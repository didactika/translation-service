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
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:57` | sí |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts:18` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| removes what passed its retention, in every target | flujo principal, RN-009 | `tests/integration/worker.spec.ts:31` |
| fails the target language, closes the request and raises the alert when a block runs out of attempts | RN-013 | `tests/integration/worker.spec.ts:67` |
| fails the whole request when its plan runs out of attempts | RN-013 | `tests/integration/worker.spec.ts:98` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-013 | `tests/integration/worker.spec.ts:111` |
| has every route of the service and no route the service lacks | contrato | `tests/contract/openapi.spec.ts:122` |
