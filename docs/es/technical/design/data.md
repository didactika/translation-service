---
title: Datos
summary: La base de datos del servicio, sus tres esquemas, todas las tablas, qué guarda cada una y durante cuánto tiempo.
order: 20
---

# Datos

El servicio usa una sola base de datos PostgreSQL con tres esquemas: `translation` para las solicitudes y sus resultados, `operations` para el trabajo del servicio y `resilientmq` para los mensajes. Solo `_prisma_migrations`, el registro de las migraciones aplicadas, reside en `public`. La imagen de migración aplica las migraciones con Prisma antes de que arranque una versión nueva.

## `translation`

![Las tablas del esquema translation y cómo se relacionan](./data-model.svg)

| Tabla | Guarda | Hasta |
|---|---|---|
| `request` | Cada solicitud: quién la pidió (`owner`), cómo llegó (`source`, `api` u `order`), su `reference` y su `priority`, el idioma principal, el tipo y el contenido, el número de fragmentos y de caracteres, el estado, su historial y su fallo | `RETENTION_REQUEST_DAYS` después de terminar. Su contenido se borra en cuanto termina |
| `target` | Cada idioma de destino: estado, rutas usadas, bloques en total y terminados, lo que se copió o se dejó, fallo | Con su solicitud |
| `block` | Cada bloque en traducción: su idioma de origen, las posiciones de sus fragmentos, sus traducciones y su ruta una vez terminado, el tiempo que dedicó el motor | El ensamblaje de su idioma, un fallo del idioma o una cancelación |
| `result` | El contenido en un idioma, con su huella, su tamaño, las rutas usadas y el tiempo que dedicó el motor | `RESULT_RETENTION_HOURS` después de terminar, o una cancelación |

Los destinos, los bloques y los resultados desaparecen con su solicitud (`ON DELETE CASCADE`). El contenido de una solicitud se guarda como JSON; un bloque guarda las posiciones de sus fragmentos en ese contenido, no su texto.

| Columna de estado | Valores |
|---|---|
| `request.status` | `QUEUED`, `PLANNING`, `TRANSLATING`, `COMPLETED`, `FAILED`, `CANCELED` |
| `target.status` | `PENDING`, `TRANSLATING`, `ASSEMBLING`, `DONE`, `FAILED`, `CANCELED` |
| `block.status` | `PENDING`, `DONE` |

`request.history` es una lista JSON de todos los estados por los que ha pasado la solicitud, cada uno con su momento según el reloj de la base de datos y, cuando lo hay, su motivo. Cada cambio de estado es un `UPDATE` condicional que añade una entrada al historial en la misma sentencia.

## `operations`

| Tabla | Guarda | Hasta |
|---|---|---|
| `process_queue` | Los trabajos: `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` y `RETENTION_CLEANUP`, con su estado, sus intentos, su prioridad, cuándo vencen, quién los tiene y su último error | `RETENTION_FINISHED_JOB_DAYS` una vez completados, omitidos o cancelados; `RETENTION_FAILED_JOB_DAYS` una vez fallidos |
| `webservice_log` | Cada llamada al motor: su operación, su ruta, su resultado o error y su duración, nunca el contenido | `RETENTION_OUTBOUND_CALL_DAYS` |
| `audit_log` | Quién pidió o canceló qué traducción, y cada llamada rechazada por falta de credencial o de ámbito | `RETENTION_AUDIT_DAYS` |
| `deleted_record` | Marcas de registros borrados. Este servicio no escribe ninguna por ahora | `RETENTION_DELETED_RECORD_DAYS` después del borrado que registran (`deleted_at`) |

| Estado del trabajo | Significado |
|---|---|
| `PENDING` | Espera a vencer y a que lo reclamen, también mientras espera una ranura libre del motor |
| `PROCESSING` | Lo tiene un worker bajo una reserva |
| `RETRYING` | Ha fallado y espera su siguiente intento |
| `COMPLETED` | Hecho |
| `FAILED` | Ha agotado sus intentos |
| `SKIPPED` | No se ha hecho de forma deliberada, por ejemplo porque su solicitud se canceló; se guarda el motivo |
| `CANCELED`, `MISSING_INFORMATION` | Tipos de final de la biblioteca de cola compartida que los trabajos de este servicio no usan |

## `resilientmq`

Las tablas de la biblioteca de mensajería:

| Tabla | Guarda | Hasta |
|---|---|---|
| `outbox_events` | Los eventos escritos con su cambio, pendientes de publicar y, después, publicados | `RETENTION_MESSAGE_DAYS` una vez publicados |
| `inbox_events` | Las órdenes recibidas, para que una entrega repetida no haga nada dos veces | `RETENTION_MESSAGE_DAYS` una vez tratadas |
| `metric_events` | Las cifras de la biblioteca de mensajería que muestra `GET /v1/operations/metrics` | `RETENTION_METRIC_DAYS` |

## Retención

El `worker` pone en cola un trabajo `RETENTION_CLEANUP` por tipo de registro cada `RETENTION_INTERVAL_MS` (una hora). Cada trabajo borra sus filas en lotes de 5,000, para que ninguna sentencia mantenga un bloqueo grande, hasta que quedan menos de 5,000.
