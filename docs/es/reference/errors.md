---
title: Errores
summary: Todos los códigos de problema que responde la API HTTP y todos los motivos por los que falla una traducción o uno de sus idiomas, qué significa cada uno, si merece la pena reintentar y qué hacer.
order: 40
---

El servicio informa de dos tipos de fallo: una llamada HTTP rechazada con un *problema*, y una traducción, o uno de sus idiomas de destino, que termina en `failed` con un *código de motivo*. Esta página enumera ambos.

## La forma de un problema

Toda llamada rechazada responde con el tipo de contenido `application/problem+json`:

```json
{
  "type": "https://translation.example.org/problems/result-not-ready",
  "title": "Conflict",
  "status": 409,
  "code": "result_not_ready",
  "detail": "The translation into en is translating; a result exists only once it is done."
}
```

| Campo | Significado |
|---|---|
| `type` | Una dirección construida a partir de `PUBLIC_BASE_URL` y del código |
| `title` | El nombre habitual del estado HTTP, para las personas |
| `status` | El estado HTTP |
| `code` | Un código estable, pensado para los programas. Base sus decisiones en este campo |
| `detail` | Lo que ha ocurrido, en palabras. Puede cambiar entre versiones |

Un problema nunca lleva una traza de la pila ni datos internos.

## Códigos de problema

| Estado | `code` | Significado | Se puede reintentar | Qué hacer |
|---|---|---|---|---|
| 400 | `invalid_request` | Un cuerpo, una ruta o una consulta no cumple el contrato, o contiene un campo o un parámetro de consulta que no está en él, o un `cursor` que el servicio no escribió; `page` y `limit` se escriben solo con dígitos decimales. `detail` indica el primer problema | No | Corregir la llamada |
| 401 | `unauthorized` | No hay credencial, o la clave o el token no son válidos, están revocados o han caducado | No | Usar una credencial válida |
| 403 | `insufficient_scope` | A la credencial le falta el ámbito de la ruta; `detail` lo indica | No | Usar una credencial con ese ámbito |
| 404 | `not_found` | La traducción o el idioma de destino no existen, o pertenecen a otro solicitante (para cancelar, también con `translations:read_all`); o la ruta no existe, o no admite ese método | No | Revisar el `uuid`, el idioma, la ruta y el método |
| 409 | `request_uuid_taken` | Otro solicitante ya ha usado este `request.uuid`, también cuando quien llama puede leer todas las solicitudes (`translations:read_all`) | No | Usar otro uuid |
| 409 | `result_not_ready` | El idioma de destino no está `done`; `detail` indica su estado | Sí, más tarde | Esperar hasta que el idioma esté `done`, o leer su fallo |
| 410 | `result_expired` | El resultado superó `RESULT_RETENTION_HOURS`: deja de estar disponible desde su `expires_at`, aunque aún no se haya borrado | No | Volver a pedir la traducción |
| 410 | `result_canceled` | La traducción se canceló antes de terminar; sus resultados se han borrado | No | Volver a pedir la traducción si aún se necesita |
| 410 | `result_failed` | Este idioma ha fallado; no tiene resultado ni lo tendrá. Su `failure` indica por qué | No | Leer el fallo del idioma |
| 413 | `payload_too_large` | El cuerpo supera `BODY_LIMIT_BYTES` | No | Dividir el contenido |
| 415 | `unsupported_media_type` | El cuerpo no se envía como JSON | No | Enviar `content-type: application/json` |
| 422 | `content_invalid` | El contenido, o `request.reference`, trae un carácter que no se puede guardar (NUL, U+0000, o media pareja sustituta), o no se puede descomponer | No | Quitar esos caracteres |
| 422 | `content_too_large` | Se supera `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` o `UNIT_MAX_CHARACTERS` o, en `POST /v1/translate`, `IMMEDIATE_MAX_TEXTS` o `IMMEDIATE_MAX_CHARACTERS` | No | Dividir el contenido o usar `POST /v1/translations` |
| 422 | `format_unsupported` | El `format` pedido no corresponde al tipo de contenido | No | Usar `json` o `text` |
| 422 | `pair_unsupported` | `POST /v1/translate`: no hay ruta para el par | No | Consultar `GET /v1/languages` |
| 422 | `translation_broken` | `POST /v1/translate`: todos los textos salieron rotos, incluso tras un segundo intento. Un solo texto que sigue roto vuelve vacío en su lugar | No | Revisar los textos |
| 422 | Otro código del motor, como `unauthorized` o `invalid_request` | `POST /v1/translate`: el motor ha rechazado la llamada; el código es el del motor, que se enumera más abajo | No | Avisar a quien opere el servicio: con `unauthorized`, la API y el motor no comparten el mismo token |
| 429 | `rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` llamadas en un minuto desde esta identidad, sumando todas las rutas, o más autenticaciones fallidas desde esta dirección, que entonces se rechaza antes de comprobar ninguna credencial. Las rutas de estado de salud no cuentan | Sí, más tarde | Reducir el ritmo |
| 500 | `internal_error` | Un error inesperado; la API lo escribe en su registro | Sí | Avisar a quien opere el servicio si se repite |
| 503 | `engine_busy` | `POST /v1/translate`: todas las ranuras del motor están ocupadas | Sí, al cabo de unos segundos | Volver a intentarlo |
| 503 | `engine_unavailable` | La API no llega al motor | Sí, más tarde | Avisar a quien opere el servicio si persiste |

`GET /health/ready` responde `503` con un cuerpo JSON propio, `{"status": "unavailable", "checks": {"database": "unavailable"}}`, no con un problema.

## Motivos de fallo

Un idioma de destino que falla, o una solicitud entera que falla, lleva un `failure`:

```json
{ "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
```

Aparece en `GET /v1/translations/{uuid}`, en `targets[].failure` para un idioma y en `failure` para la solicitud entera, y en el evento `translation_failed`. `retryable` indica si volver a pedirla, con un `request.uuid` nuevo, puede funcionar; `attempts` es cuántas veces se intentó el trabajo.

| `reason_code` | Falla | Significado | `retryable` | Qué hacer |
|---|---|---|---|---|
| `pair_unsupported` | Un idioma | Ninguna ruta traduce el idioma principal a este idioma | No | Elegir un modelo que cubra el par; véase [Elegir un modelo](page:guides/choose-a-model) |
| `translation_broken` | Un idioma | Todas las traducciones de un bloque salieron rotas, incluso después de un segundo intento. Unos pocos fragmentos rotos no hacen fallar el idioma: se enumeran en su `review` | No | Revisar el texto: ruido, repeticiones o texto que no es lenguaje |
| `content_too_large` | La solicitud, mediante una orden; o un idioma | El contenido de una orden supera los límites (a través de la API, el mismo caso se rechaza con `422`); o la traducción de un idioma no cabe en eventos de `EVENT_MAX_BYTES` | No | Dividir el contenido |
| `content_invalid` | La solicitud, mediante una orden | El contenido de una orden trae un carácter que no se puede guardar (NUL o media pareja sustituta). A través de la API, el mismo caso se rechaza con `422` | No | Quitar esos caracteres |
| `model_not_resident` | Un idioma | El motor respondió `ENGINE_NOT_RESIDENT_LIMIT` veces seguidas que el modelo de la ruta no está cargado | No | Avisar a quien opere el servicio: las rutas nombran un modelo que el motor no carga |
| Otro código del motor, como `invalid_request` | Un idioma | El motor rechazó la llamada y dijo que volver a pedirla no puede funcionar | No | Avisar a quien opere el servicio |
| `engine_unavailable` | Un idioma, o la solicitud | El trabajo agotó sus intentos (`WORKER_MAX_ATTEMPTS`, 10 por defecto) tras errores del motor, o esperó a un motor que no responde más de lo que permite el worker | Sí | Volver a pedirla cuando el motor funcione |
| `retries_exhausted` | Un idioma, la solicitud o una orden | El trabajo agotó sus intentos por otros motivos, como errores de la base de datos | Sí | Volver a pedirla; avisar a quien opere el servicio |
| `targets_failed` | La solicitud | Han fallado todos los idiomas, con códigos distintos; cada idioma lleva el suyo | Depende | Leer el fallo de cada idioma |

Un idioma falla por separado: los demás continúan. La solicitud termina en `completed` cuando todos los idiomas están hechos, en `partially_completed` cuando unos están hechos y otros han fallado, y en `failed`, con un `failure`, cuando ninguno está hecho. La solicitud entera también falla cuando su plan agota los intentos, o cuando una orden supera los límites o no se puede guardar.

En `translation_request_completed`, cada idioma que ha fallado lleva su `reason_code`.

## Códigos del motor

Estos códigos viajan entre el plano de control y el motor y no llegan como tales a un solicitante. Aparecen en los registros del `worker` y en el registro de las llamadas al motor.

| Estado | `code` | Significado | Qué hace el plano de control |
|---|---|---|---|
| 429 | `engine_full` | Todas las ranuras están ocupadas; `Retry-After: 2` | El bloque espera y vuelve sin gastar un intento; `POST /v1/translate` responde `503 engine_busy` |
| 422 | `pair_unsupported` | No hay ruta para el par | El idioma falla |
| 422 | `translation_broken` | La traducción ha salido rota | El idioma falla |
| 409 | `model_not_resident` | Se está cargando el modelo de la ruta | El bloque espera sin gastar un intento; tras `ENGINE_NOT_RESIDENT_LIMIT` respuestas seguidas el idioma falla |
| 400 | `invalid_request` | La llamada está mal formada, o supera `ENGINE_MAX_ITEMS` o `ENGINE_MAX_ITEM_CHARS` (`retryable: false`) | El idioma falla de inmediato con este código |
| 4xx | Cualquier otro código con `retryable: false` | El motor rechazó la llamada y dice que volver a pedirla no puede funcionar | El idioma falla de inmediato con este código |
| 4xx | Cualquier otro código con `retryable: true` | El motor rechazó la llamada y dice que puede funcionar más tarde | Se reintenta |
| 401, 403, 404 | `unauthorized`, `not_found`… | El token no coincide, o no existe esa ruta de `engine/v1`: el motor no se puede usar tal como está configurado | Se espera |
| 500 | `engine_error` | El motor ha fallado mientras traducía | Se reintenta |
| 502, 503, 504, ninguno | `engine_unavailable` | Sin respuesta, una conexión cerrada, un error de pasarela o una llamada más larga que `ENGINE_TIMEOUT_MS` desde que se envía hasta el final de su respuesta | Se espera |

«Se reintenta» significa que se gasta el intento y el trabajo vuelve tras una espera aleatoria: hasta 2 segundos después del primer intento, hasta 4 después del segundo, hasta 8 después del tercero, duplicándose cada vez, con un máximo de 15 minutos. El intento que alcanza `WORKER_MAX_ATTEMPTS` (10 por defecto) termina el trabajo: su idioma, o su solicitud en el caso de un plan, falla con `engine_unavailable`, y se publica `notification_generated`.

«Se espera» significa que no se gasta ningún intento: el trabajo vuelve a preguntar cada 5 segundos durante `ENGINE_UNAVAILABLE_GRACE_MS` desde su propia primera llamada sin respuesta, y después cada 30 segundos, y la solicitud indica `waiting_for: engine_unavailable`. Cuánto espera en total un trabajo lo marca el límite del worker; pasado ese límite, su idioma, o su solicitud en el caso de un plan, falla con `engine_unavailable`. Véase [Cómo funciona](page:concepts/how-it-works).
