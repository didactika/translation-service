---
title: Cómo funciona
summary: La vida de una traducción desde la solicitud hasta su final, todos los estados, los procesos y los trabajos que la hacen avanzar, los eventos que publica y lo que ocurre ante fallos y reinicios.
order: 10
---

Esta página sigue una solicitud desde que llega hasta que termina. Nombra todos los estados, todos los trabajos y todos los eventos, e indica qué ocurre cuando algo falla.

## El recorrido de una solicitud

```text
requester ──POST /v1/translations or order translate_content──► api / subscriber ──► request + TRANSLATION_PLAN
worker ──TRANSLATION_PLAN──► engine: routes; pieces copied, left or cut into blocks per target language
worker ──TRANSLATION_BLOCK (in parallel)──► engine: translate the block             ──► translation_started
worker ──TRANSLATION_ASSEMBLY (per language)──► content rebuilt, fingerprint, result ──► translation_completed
       the last language to end closes the request                                  ──► translation_request_completed
```

### 1. Llegada

Una solicitud llega a través de la API (`POST /v1/translations`) o como la orden `translate_content` que lee el `subscriber`. Las dos vías pasan por el mismo código, así que el mismo cuerpo da el mismo resultado, llegue por donde llegue.

El servicio descompone primero el contenido en fragmentos (véase [Tipos de contenido](page:concepts/content-kinds)) y comprueba los límites: el número de idiomas de destino (`MAX_TARGETS`), de fragmentos (`MAX_UNITS`), de caracteres (`MAX_CHARACTERS`) y de caracteres de un solo fragmento (`UNIT_MAX_CHARACTERS`).

- A través de la API, el contenido que supera un límite se rechaza con `422 content_too_large` y no se guarda nada.
- A través de una orden, la solicitud se guarda ya en estado `failed` y se publica `translation_failed`, porque quien envió la orden espera un evento.

Si `request.uuid` ya existe, no se crea nada nuevo: la API responde `200` con la solicitud tal como está. En una sola transacción de base de datos, el servicio guarda la solicitud en el estado `queued`, una entrada por idioma de destino en el estado `pending` y un trabajo `TRANSLATION_PLAN`.

### 2. Plan

Un `worker` toma el plan y pasa la solicitud a `planning`. Pide al motor sus rutas, es decir, el modelo que usa para cada par de idiomas. Después, para cada idioma de destino:

| Fragmento | Qué ocurre |
|---|---|
| Ya está en el idioma de destino | Se copia tal cual y se cuenta en `copied` |
| Está en un idioma con una ruta al idioma de destino | Se traduce |
| Está en un idioma secundario sin ruta al idioma de destino | Se deja tal cual y se cuenta en `untranslated` |

Si ninguna ruta traduce el idioma principal a un idioma de destino, ese idioma falla de inmediato con `pair_unsupported` y los demás continúan.

Los fragmentos que hay que traducir se cortan en *bloques* de como máximo `BLOCK_UNITS` fragmentos (200 por defecto), cada uno de un solo idioma de origen. En una sola transacción, la solicitud pasa a `translating`, cada idioma de destino pasa a `translating` con su número de bloques, cada bloque se guarda con los fragmentos que envía al motor y se pone en cola un trabajo `TRANSLATION_BLOCK` por bloque. Un idioma sin nada que traducir pasa directamente a `assembling`. Mientras no se pueden leer las rutas del motor, la solicitud sigue en `planning` y lo indica en `waiting_for`.

### 3. Bloques

Los bloques son independientes: cualquier worker toma cualquier bloque, en cualquier orden, y varios a la vez. Para cada bloque, el worker lee solo el bloque, nunca el contenido entero, lo pasa a `translating` mientras está en el motor y envía sus fragmentos al motor, que los traduce con la ruta de su par y responde con una traducción por fragmento. El primer bloque de una solicitud publica `translation_started` y fija `started_at`.

Una respuesta se guarda si trae una traducción por fragmento. Los fragmentos que el motor señala como rotos, después de intentar cada uno dos veces, se guardan como los dejó (vacíos, o con el original cuando es una sola palabra corta) y se enumeran en el `review` de su idioma, para que unos pocos fragmentos inservibles no hagan fallar un idioma entero y quien lo pidió decida qué hacer con ellos. Una respuesta corta, o con elementos rotos que el motor no señala, se vuelve a pedir, gastando un intento, hasta `BLOCK_BROKEN_RETRIES` veces (2 por defecto); después el idioma falla con `translation_broken`.

Cuando termina el último bloque de un idioma, el idioma pasa a `assembling` y el worker pone en cola el trabajo `TRANSLATION_ASSEMBLY` de ese idioma.

### 4. Ensamblaje

El ensamblaje de un idioma devuelve cada fragmento traducido a su sitio, construye un contenido del mismo tipo que el pedido (los mismos textos, los mismos segmentos con sus tiempos o el mismo documento con su marcado) y lo corta en eventos. Primero se comprueba lo que puede fallar para siempre: un resultado que no cabe en eventos de `EVENT_MAX_BYTES` hace fallar el idioma de inmediato con `content_too_large`. Después, en una sola transacción:

- el resultado se guarda con su huella hasta `RESULT_RETENTION_HOURS` (168 horas, siete días, por defecto);
- los bloques del idioma conservan sus filas, `done`, sin sus textos;
- se publica `translation_completed` con todo el contenido traducido, en partes ordenadas cuando no cabe en un solo evento (`EVENT_MAX_BYTES`);
- el idioma pasa a `done`.

### 5. Final

Cuando termina el último idioma abierto, termina la solicitud:

| Final | Cuándo | Evento |
|---|---|---|
| `completed` | Todos los idiomas están `done` | `translation_request_completed` con `status: completed`, `partial: false` y el resultado de cada idioma |
| `partially_completed` | Todos los idiomas han terminado, unos están `done` y otros han fallado | `translation_request_completed` con `status: partially_completed` y `partial: true` |
| `failed` | Todos los idiomas han terminado y ninguno está `done` | `translation_request_completed` con `status: failed` y un `failure` que resume los de los idiomas |
| `failed` | No se pudo hacer el propio plan, o una orden superaba los límites | `translation_failed` sin `target_language` |
| `canceled` | Alguien la ha cancelado | `translation_canceled` |

Una solicitud termina exactamente con uno de estos tres eventos. Cuando termina, se borra su contenido; solo se conservan los resultados, hasta que vence su retención.

## Estados

| Solicitud | Significado |
|---|---|
| `queued` | Guardada; su plan espera a un worker |
| `planning` | Un worker está decidiendo sus rutas y sus bloques |
| `translating` | Se están haciendo sus bloques y sus ensamblajes |
| `completed` | Terminada con todos los idiomas hechos |
| `partially_completed` | Terminada con unos idiomas hechos y otros fallidos |
| `failed` | Terminada sin ningún idioma hecho; `failure` siempre indica por qué |
| `canceled` | Cancelada antes de terminar, o antes de llegar; lo que quedaba de ella se ha borrado |

Una solicitud abierta indica además en `waiting_for` qué espera aparte de su propio trabajo: `none`, `engine_capacity` (el motor está lleno o cargando el modelo de una ruta) o `engine_unavailable` (el motor no responde). Vale `none` cuando la solicitud termina.

| Idioma de destino | Significado |
|---|---|
| `pending` | Espera al plan |
| `translating` | Se están traduciendo sus bloques; `blocks.done` de `blocks.total` indica el avance |
| `assembling` | Todos sus bloques están traducidos; se está volviendo a montar su contenido |
| `done` | Su resultado puede leerse |
| `failed` | No se ha podido traducir; `failure.reason_code` indica por qué |
| `canceled` | Su solicitud se canceló antes de que terminara |

| Bloque | Significado |
|---|---|
| `pending` | Espera a un worker, o a volver a pedirse |
| `translating` | Está ahora en el motor |
| `done` | Traducido |
| `failed` | Su idioma falló antes de que se tradujera |
| `canceled` | Su solicitud se canceló antes de que se tradujera |

La API no muestra los bloques; `blocks.done` de `blocks.total` los cuenta. `GET /v1/translations/{uuid}` muestra la solicitud y sus idiomas, con el historial de la solicitud: cada estado por el que ha pasado y cuándo, según el reloj de la base de datos.

## Procesos y trabajos

| Trabajo | Lo ejecuta | Qué hace | A la vez por worker |
|---|---|---|---|
| `TRANSLATION_PLAN` | `worker` | Rutas, fragmentos copiados y dejados, bloques | `WORKER_PLAN_CONCURRENCY` (2) |
| `TRANSLATION_BLOCK` | `worker` | Un bloque, a través del motor | `WORKER_CONCURRENCY` (8) |
| `TRANSLATION_ASSEMBLY` | `worker` | El resultado de un idioma | 2 |
| `RETENTION_CLEANUP` | `worker` | Borra lo que ha superado su retención | 1 |

Los demás procesos no ejecutan trabajos: la `api` guarda las solicitudes y las lee, el `subscriber` guarda las solicitudes de las órdenes y el `publisher` envía al bus de mensajes los eventos de la bandeja de salida.

Los trabajos se reclaman por orden de prioridad (`high`, después `normal`, después `low`) y después por antigüedad. Una solicitud pedida a través de la API va antes que cualquier solicitud que llegó como orden por el bus, sean cuales sean sus prioridades; lo que ya está en marcha no se detiene, el siguiente hueco libre es para ella. Un trabajo se mantiene bajo una *reserva* que el worker renueva mientras trabaja; nunca toman varios workers el mismo trabajo.

## Traducir al momento

`POST /v1/translate` no usa la cola. La `api` comprueba los límites (`IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS`), envía los textos al motor como un solo bloque y responde con las traducciones. No se guarda nada. Cuando los dos idiomas son el mismo, los textos vuelven tal como están, con la ruta `copy`. Un motor lleno responde `503 engine_busy`; véase [Traducir textos cortos al momento](page:guides/translate-texts-now).

## Cancelación

`DELETE /v1/translations/{uuid}` o la orden `cancel_translation` cancelan una solicitud que aún está en `queued`, `planning` o `translating`. En una sola transacción, la solicitud pasa a `canceled`, los idiomas aún abiertos pasan a `canceled`, los bloques sin traducir pasan a `canceled` y todos los bloques pierden sus textos, se retiran los trabajos aún en cola (`CANCELED`, con el motivo en `details.lastReason`), se borran el contenido y los resultados, y se publica `translation_canceled`. Una solicitud que ya ha terminado (`completed`, `partially_completed`, `failed` o `canceled`) se queda exactamente como está, con sus resultados.

Una orden de cancelación puede llegar antes que la orden que pide la solicitud. En ese caso, el servicio guarda una solicitud cancelada con ese `uuid`, y la orden posterior no crea trabajo.

## Fallos y reinicios

| Qué falla | Qué ocurre |
|---|---|
| El motor está lleno | Responde `429` con `Retry-After: 2`. El bloque vuelve a la cola durante 2 a 3 segundos, sin gastar un intento, y la solicitud indica `waiting_for: engine_capacity` |
| El motor está cargando el modelo de la ruta | Responde `409 model_not_resident`. El bloque espera como con el motor lleno; tras `ENGINE_NOT_RESIDENT_LIMIT` respuestas seguidas (30 por defecto) el idioma falla con `model_not_resident` |
| No se puede usar el motor: no responde, una llamada dura más de `ENGINE_TIMEOUT_MS` (30 minutos, desde que se envía hasta el final de su respuesta), un error de pasarela (`502`, `503`, `504`) o un token o una ruta que no acepta (`401`, `403`, `404`) | El trabajo espera sin gastar intentos y la solicitud indica `waiting_for: engine_unavailable`. Vuelve a preguntar cada 5 segundos durante `ENGINE_UNAVAILABLE_GRACE_MS` (5 minutos) desde su propia primera llamada sin respuesta, y después cada 30 segundos. Cuánto espera en total lo marca el límite del worker; pasado ese límite el trabajo falla como uno sin intentos, con `engine_unavailable` |
| El motor responde con un error propio (`500`), o rechaza una llamada que dice que puede funcionar más tarde | Se gasta el intento y el trabajo se reintenta tras una espera aleatoria: hasta 2 segundos después del primer intento, hasta 4 después del segundo, hasta 8 después del tercero, duplicándose cada vez, con un máximo de 15 minutos |
| El motor rechaza una llamada que dice que no puede volver a funcionar (`retryable: false`), sea cual sea el código | El idioma falla de inmediato con el código del motor, por ejemplo `invalid_request` |
| El motor no tiene ruta para el par de un bloque | El idioma falla con `pair_unsupported` |
| El motor no consigue producir una traducción utilizable de algunos fragmentos | Se dejan vacíos y se enumeran en el `review` de su idioma, que termina `done`. El idioma solo falla con `translation_broken` cuando todos los fragmentos de una llamada salen rotos, o tras `BLOCK_BROKEN_RETRIES` respuestas cortas. Véase [Segmentos y alineación](page:concepts/segments-and-alignment) |
| Cualquier otro error dentro de un trabajo, como un error de la base de datos | Se gasta el intento y el trabajo se reintenta con la misma espera creciente |
| Un trabajo gasta su último intento | El intento que alcanza `WORKER_MAX_ATTEMPTS` (10 por defecto) termina el trabajo en `FAILED`. Con el valor predeterminado, las esperas entre intentos suman de media unos 8.5 minutos y como máximo unos 17 minutos, de modo que un trabajo aguanta un motor que se reinicia o se actualiza. Cuando se gasta el último intento, un bloque o un ensamblaje hace fallar su idioma, y un plan hace fallar toda la solicitud. El motivo es `engine_unavailable` cuando un intento del trabajo falló por culpa del motor, y `retries_exhausted` en los demás casos. Se publica `notification_generated` |
| Un worker muere | Sus trabajos siguen reservados hasta que caduca su *reserva* (cinco minutos con los ajustes predeterminados); entonces los toma otro worker, y la ejecución perdida cuenta como intento, así que un trabajo que tumba una y otra vez a su worker falla al llegar a `WORKER_MAX_ATTEMPTS`. Un resultado tardío del worker muerto se descarta: solo puede escribirlo el worker que tiene la reserva |
| Un trabajo no deja de esperar | Cada espera cuenta desde la primera; tras seis horas esperando el trabajo falla y dice qué esperaba |
| Dos idiomas terminan en el mismo instante | La fila de la solicitud se bloquea antes de cerrarla, así que exactamente uno de los dos la cierra. Todo cambio en una solicitud, sus idiomas o sus bloques bloquea primero la solicitud, así que dos cambios nunca se esperan el uno al otro en círculo |
| No se puede aplicar una orden | Cada orden de un lote se aplica en un punto de guardado propio: las demás se conservan, y esa gasta un intento y vuelve más tarde. En su último intento, un `translate_content` se convierte en una solicitud fallida con `translation_failed` (`retries_exhausted`) y se publica `notification_generated` |
| Una orden trae un texto que no se puede guardar (NUL, media pareja sustituta) | Su solicitud falla de inmediato con `content_invalid` y `translation_failed`. A través de la API, el mismo contenido responde `422 content_invalid` |
| El bus de mensajes no está disponible | Los eventos esperan en la bandeja de salida y las órdenes esperan en el broker de mensajes. No se pierde nada |
| La API se reinicia | Las solicitudes ya están guardadas; no se pierde nada |
| El motor se reinicia | Los bloques en curso no consiguen conectar y lo esperan sin gastar intentos; el motor vuelve a cargar sus modelos y sigue atendiendo |

Un idioma que falla nunca retiene a los demás: la solicitud termina en `partially_completed` si al menos un idioma está hecho y otro ha fallado.

## Qué guarda el servicio y durante cuánto tiempo

| Dato | Se conserva hasta |
|---|---|
| El contenido de una solicitud | Que la solicitud termina |
| Los textos de los bloques de un idioma | Su ensamblaje, un fallo o una cancelación; las filas de los bloques se conservan, con su estado, mientras exista la solicitud |
| El resultado de un idioma | `RESULT_RETENTION_HOURS` después de terminar (168 horas), o una cancelación de la solicitud antes de terminar |
| La solicitud, sus idiomas y su historial | `RETENTION_REQUEST_DAYS` después de terminar (30 días) |
| Trabajos, llamadas al motor, auditoría, mensajes, métricas | Su propia variable `RETENTION_*`; véase [Operación](page:guides/operations) |
