---
id: UC-009
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operar el servicio — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | [Análisis](../../../analysis/use-cases/operateService/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/operateService/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `OperationsController`, `OperationsService` | ruta HTTP, servicio | `src/modules/operations/` |
| `EngineInfoController.capacity` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `ServiceWorker.saveResult`, `onIdle` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts` |
| `JobFailureNotice` | alertas | `src/modules/requests/job-failure-notice.ts` |
| `OutboxAbandonment` | alertas | `src/modules/events/outbox-abandonment.ts` |
| Contadores del motor (`Counters`, `/metrics`) | motor | `engine/translation_engine/engine.py`, `server.py` |

## Secuencia

### Lo que consulta el operador

![Lo que consulta el operador](./sequence.svg)

### Lo que hace el worker por su cuenta

![Lo que hace el worker por su cuenta](./sequence-background.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200`, o `503` cuando la base de datos no responde |  |
| `GET /v1/operations/queue` |  | `200` trabajos pendientes, en proceso, en reintento y fallidos por tipo | `401`, `403`, `429` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON o texto de Prometheus | `401`, `403`, `429` |
| `GET /v1/operations/engine` |  | `200` capacidad del motor | `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /metrics` del motor | token del motor | `translation_engine_requests_total`, `items_total`, `characters_total`, `retranslated_total`, `broken_total`, `refused_full_total`, `compute_seconds_total`, `slots`, `slots_free` | `401` |
| `<namespace>.notification_generated` |  | `notification` (`kind`: `translation_job_failed`, `order_undeliverable`; `severity`, `details_version`, `details`) |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.process_queue` | lee, inserta `RETENTION_CLEANUP` y borra los trabajos terminados y fallidos |
| `operations.engine_call`, `audit_log` | lee, borra |
| `translation.request`, `result` | borra lo que pasó su retención; idiomas o solicitudes que hace fallar un trabajo fallido |
| `resilientmq.*` | lee las métricas; borra lo que pasó su retención; aparta una orden que ninguna cola recoge |
