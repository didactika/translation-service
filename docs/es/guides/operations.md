---
title: Operación
summary: Cómo saber si el servicio está sano, las métricas del servicio y del motor, la cola, los registros, qué se borra y cuándo, qué vigilar y qué alertas configurar.
order: 120
---

Esta guía es para quien opera el servicio en el día a día. Enumera lo que el servicio informa sobre sí mismo y qué hacer con ello.

## Estado de salud

| Ruta | Proceso | Responde |
|---|---|---|
| `GET /health/live` | `api` | `200 {"status":"ok"}` mientras el proceso se ejecuta |
| `GET /health/ready` | `api` | `200` cuando la base de datos responde; `503` con `"database": "unavailable"` cuando no responde |
| `GET /engine/v1/health` | Motor, solo dentro de la red | `200 {"status":"ok"}` una vez cargados sus modelos; `503 {"status":"loading"}` antes |

Ninguna necesita credencial. La API está lista aunque el motor no lo esté: su disponibilidad solo comprueba la base de datos. El `worker`, el `subscriber` y el `publisher` no tienen ruta HTTP; vigílelos a través de la cola, las métricas y sus registros.

## Lo que el motor puede hacer ahora

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/engine
```

Necesita `operations:read` y responde con el plan del motor: `cores`, `slots`, `slots_free`, `threads_per_slot`, `batch_size` (en tokens), `memory_budget_bytes`, `model`, `languages` y `models`. `503 engine_unavailable` significa que la API no llega al motor. Véase [Bloques y capacidad](page:concepts/blocks-and-capacity).

## La cola

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/queue
```

```json
{
  "types": [
    { "type": "TRANSLATION_BLOCK", "pending": 24, "processing": 4, "retrying": 0, "failed": 0, "oldest_pending_seconds": 12 },
    { "type": "TRANSLATION_PLAN", "pending": 0, "processing": 1, "retrying": 0, "failed": 0, "oldest_pending_seconds": 0 }
  ]
}
```

| Campo | Significado |
|---|---|
| `type` | `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` o `RETENTION_CLEANUP` |
| `pending` | Trabajos en espera, incluidos los bloques que esperan una ranura libre del motor |
| `processing` | Trabajos que un worker tiene ahora |
| `retrying` | Trabajos que han fallado y esperan a reintentarse |
| `failed` | Trabajos que han agotado sus intentos, conservados `RETENTION_FAILED_JOB_DAYS` |
| `oldest_pending_seconds` | Cuánto hace que venció el trabajo pendiente más antiguo |

## Métricas

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/metrics
```

```json
{
  "messaging": { "window_seconds": 3600, "published": 210, "consumed": 60, "retried": 0, "dead_lettered": 0, "reconnections": 0 },
  "queue": { "pending": 24, "processing": 5, "failed": 0 },
  "engine_calls": [{ "operation": "translate", "total": 180, "retrying": 1, "failed": 1, "average_ms": 940 }]
}
```

Las cifras cubren la última hora. `messaging` cuenta lo que han hecho en el bus el `subscriber` y el `publisher`, cuando `RESILIENTMQ_METRICS_ENABLED` está activado; `queue` suma la cola; `engine_calls` cuenta las llamadas al motor por `operation` (`translate`, `routes`, `capacity`), las que han fallado y su tiempo medio. Con la cabecera `Accept: text/plain`, las mismas cifras llegan en el formato de texto de Prometheus:

| Métrica | Significado |
|---|---|
| `service_messages_published_last_hour`, `service_messages_consumed_last_hour`, `service_messages_retried_last_hour`, `service_messages_dead_lettered_last_hour`, `service_messages_reconnections_last_hour` | Las cifras de `messaging` |
| `service_queue_pending`, `service_queue_processing`, `service_queue_failed` | Las cifras de `queue` |
| `service_engine_calls_last_hour{operation="…"}` | Llamadas al motor |
| `service_engine_calls_failed_last_hour{operation="…"}` | Llamadas al motor que han fallado, incluidos los rechazos de un motor lleno |
| `service_engine_call_average_ms{operation="…"}` | Su tiempo medio, en milisegundos |

### Las métricas del motor

El motor tiene sus propios contadores, en el formato de texto de Prometheus, en `GET /metrics` del motor (puerto 8091). La ruta solo es accesible dentro de la red y necesita el token del motor. Cuentan desde que arrancó el motor:

| Métrica | Significado |
|---|---|
| `translation_engine_requests_total` | Llamadas traducidas |
| `translation_engine_items_total` | Textos y segmentos traducidos |
| `translation_engine_characters_total` | Caracteres traducidos |
| `translation_engine_retranslated_total` | Fragmentos traducidos una segunda vez porque la primera traducción parecía rota |
| `translation_engine_broken_total` | Traducciones que siguieron rotas |
| `translation_engine_refused_full_total` | Llamadas rechazadas con `429` porque todas las ranuras estaban ocupadas |
| `translation_engine_compute_seconds_total` | Segundos dedicados a traducir |
| `translation_engine_slots`, `translation_engine_slots_free` | Ranuras, y ranuras libres ahora |

## Registros

Todos los procesos escriben en su salida estándar. `SERVICE_LOG_LEVEL` fija cuánto (`INFO` en producción por defecto).

| Proceso | Qué escribe |
|---|---|
| `worker` | Una línea por cada trabajo que termina, como `TRANSLATION_BLOCK #812 — succeeded in 3.4s · 4 running · 20 left`; una línea con el error por cada trabajo que falla o se reintenta; un aviso cuando recupera trabajos cuya reserva ha caducado |
| `api` | Cada error `500`, con su causa; los cambios del archivo de claves |
| `subscriber` | Cada orden ignorada porque no cumple su esquema, con el motivo |
| Motor | Al arrancar, los núcleos, la memoria, las ranuras y los hilos que ha planificado y el lote más grande de sus modelos en tokens, como `[engine] 8 cores, 8.0 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1`; el puerto en el que escucha; y el número de modelos y rutas una vez cargados. No registra cada llamada; sus contadores indican lo que ha ocurrido |

## Qué se conserva y durante cuánto tiempo

El `worker` pone en cola un trabajo de limpieza para cada tipo de registro cada `RETENTION_INTERVAL_MS` (una hora), y borra en lotes de 5,000 filas.

| Registro | Se borra | Variable | Valor predeterminado |
|---|---|---|---|
| Resultados | Pasado su `expires_at` | `RESULT_RETENTION_HOURS` | 168 horas |
| Solicitudes terminadas, con sus idiomas | Después de terminar | `RETENTION_REQUEST_DAYS` | 30 días |
| Trabajos completados, omitidos o cancelados | Después de su último cambio | `RETENTION_FINISHED_JOB_DAYS` | 7 días |
| Trabajos fallidos | Después de su último cambio | `RETENTION_FAILED_JOB_DAYS` | 30 días |
| Registro de las llamadas al motor | Después de la llamada | `RETENTION_ENGINE_CALL_DAYS` | 30 días |
| Registro de auditoría | Después de la entrada | `RETENTION_AUDIT_DAYS` | 365 días |
| Eventos ya publicados y órdenes ya tratadas | Después de escribirse | `RETENTION_MESSAGE_DAYS` | 7 días |
| Métricas de la biblioteca de mensajería | Después de escribirse | `RETENTION_METRIC_DAYS` | 30 días |

El contenido de una solicitud no está en esta lista: se borra cuando la solicitud termina.

## Qué vigilar

| Qué vigilar | Sano | Revisar cuando |
|---|---|---|
| Eventos `notification_generated` | Ninguno | Llega alguno: un trabajo ha agotado sus intentos |
| Bloques `retrying` en la cola | Cero o pocos | Aumentan: el motor falla, o responde corto o roto. Cada llamada así gasta un intento, y un bloque que los gasta todos hace fallar su idioma |
| Solicitudes con `waiting_for: engine_unavailable` | Ninguna | Alguna se queda: el motor no responde, se cuelga más de `ENGINE_TIMEOUT_MS` o rechaza el token. Sus bloques esperan sin gastar intentos, hasta el límite del worker |
| `oldest_pending_seconds` de `TRANSLATION_BLOCK` | De segundos a unos pocos minutos | No deja de crecer: el motor no da abasto. Añada núcleos al motor o revise `WORKER_CONCURRENCY` frente a sus ranuras |
| `failed` de `engine_calls` | Una parte pequeña de `total` | Falla la mayoría de las llamadas: el motor está lleno casi siempre o no responde |
| `translation_engine_refused_full_total` | Crece despacio | Crece tan rápido como las llamadas: los workers piden muchos más bloques que ranuras hay |
| `translation_engine_broken_total` | Cerca de cero | Crece: algunos fragmentos no se traducen. Se dejan vacíos y se indican en el `review` de su idioma; un idioma falla con `translation_broken` solo cuando todos los textos de una llamada salen rotos |
| `/health/ready` de la API | `200` | `503`: la base de datos no responde |
| `dead_lettered` de `messaging` | Cero | Por encima de cero: hay órdenes que no se pudieron guardar tras `ORDER_MAX_ATTEMPTS`; están en `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) |

### Alertas

- Envíe cada `notification_generated` a quien opere el servicio. Su `details` indica el trabajo, la solicitud, el idioma, el bloque, el motivo y los intentos.
- Alerte cuando la API no esté lista durante más de unos minutos.
- Alerte cuando los bloques `retrying` sigan por encima de cero durante varios minutos: el motor está fallando. Con los 10 intentos predeterminados, las esperas entre los intentos de un bloque (hasta 2, 4, 8 … 512 segundos) suman de media unos 8.5 minutos y como máximo unos 17 minutos antes de que su idioma falle con `engine_unavailable`.
- Alerte cuando haya solicitudes con `waiting_for: engine_unavailable` durante varios minutos: no se puede usar el motor, y nada avanza hasta que se pueda.
- Un `notification_generated` de tipo `order_undeliverable` indica que una orden a otro servicio se apartó tras `OUTBOX_ORDER_MAX_AGE_MS` sin una cola que la tomara; queda en la bandeja de salida como `ABANDONED` hasta `RETENTION_MESSAGE_DAYS`.
- Alerte cuando la cola `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) de RabbitMQ no esté vacía.

## Auditoría

Cada solicitud pedida y cada cancelación a través de la API se escriben en el registro de auditoría con la identidad, la acción y la solicitud; también cada llamada rechazada por falta de credencial o de ámbito. El registro se conserva `RETENTION_AUDIT_DAYS` (365 días).
