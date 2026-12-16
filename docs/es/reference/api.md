---
title: API
summary: Todos los endpoints de la API HTTP con su método, su ruta, su ámbito, lo que hacen, sus parámetros y sus respuestas principales, agrupados por tema.
order: 20
---

La API HTTP es la versión 1, bajo `/v1`, más dos rutas de estado de salud. El [documento OpenAPI](asset:api/openapi.yaml) es el contrato, con todos los campos y un ejemplo de cada respuesta; las pruebas del servicio la comprueban frente al contrato.

## Convenciones

| Tema | Regla |
|---|---|
| Credencial | `Authorization: Bearer <service key or JWT>` en todas las rutas salvo `/health/live` y `/health/ready` |
| Cuerpos | JSON. Un campo que no está en el contrato se rechaza con `400 invalid_request` |
| Identificadores | Todo identificador que es un uuid se llama `uuid`; nunca se devuelve un identificador interno de la base de datos |
| Tiempos | ISO 8601 en UTC con milisegundos, como `2026-12-11T09:00:01.000Z`; los tiempos de los segmentos, en milisegundos enteros |
| Códigos de idioma | Dos o tres letras minúsculas, ISO 639-1 cuando existe, con una región opcional: `es`, `pt-br` |
| Listas | HAL, como las escribe @didactika/prisma-autoread: `page`, `limit` o `cursor` de entrada; `data`, `pagination` y `_links` de salida |
| Errores | `application/problem+json` con un `code` estable; véase [Errores](page:reference/errors) |
| Límites | `RATE_LIMIT_PER_MINUTE` llamadas por identidad, sumando todas las rutas; por encima, `429 rate_limited`. Las rutas de estado de salud no cuentan |
| Cabeceras de todas las respuestas | `cache-control: no-store`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer` y una `content-security-policy` restrictiva |

## Traducciones

| Método y ruta | Ámbito | Qué hace |
|---|---|---|
| `POST /v1/translations` | `translations:write` | Pide una traducción |
| `GET /v1/translations` | `translations:read` | Enumera las traducciones, primero las más recientes |
| `GET /v1/translations/{uuid}` | `translations:read` | Lee una traducción: estado, historial y estado de cada idioma de destino |
| `DELETE /v1/translations/{uuid}` | `translations:write` | Cancela una traducción y borra lo que queda de ella |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `translations:read` | Lee el resultado de un idioma de destino |

Sin `translations:read_all`, cada ruta de este grupo ve solo las traducciones de la identidad que llama.

### `POST /v1/translations`

El mismo cuerpo que la orden `translate_content`, sin su sobre.

| Campo | Obligatorio | Significado |
|---|---|---|
| `request.uuid` | No | Su uuid para la solicitud; el servicio crea uno cuando se omite |
| `request.reference` | No | Texto libre suyo, de como máximo 200 caracteres, que se devuelve sin cambios. Sin secretos ni datos personales |
| `request.priority` | No | `high`, `normal` (valor predeterminado) o `low` |
| `source_language` | Sí | El idioma principal |
| `target_languages` | Sí | Al menos uno; como máximo `MAX_TARGETS`. Un idioma repetido se cuenta una vez |
| `content` | Sí | `{ "type": "texts", "items": [...] }`, `{ "type": "segments", "items": [...] }` o `{ "type": "document", "format": "...", "text": "..." }`, con `format` igual a `plain`, `markdown` o `html`. Véase [Tipos de contenido](page:concepts/content-kinds) |

| Respuesta | Cuándo |
|---|---|
| `201` | La solicitud se ha guardado y puesto en cola. El cuerpo es la traducción, en el estado `queued` |
| `200` | El `request.uuid` ya existía: el cuerpo es esa traducción tal como está, y no se ha creado trabajo nuevo |
| `400 invalid_request` | El cuerpo no cumple el contrato |
| `409 request_uuid_taken` | Otro solicitante ya ha usado este `request.uuid`, también cuando quien llama tiene `translations:read_all` |
| `422 content_too_large` | Se supera `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` o `UNIT_MAX_CHARACTERS`; no se guarda nada |

### `GET /v1/translations`

| Parámetro | Significado |
|---|---|
| `status` | `queued`, `planning`, `translating`, `completed`, `partially_completed`, `failed` o `canceled` |
| `reference` | Exactamente este `request.reference` |
| `page` | La página, desde 1; 1 por defecto; no junto con `cursor` |
| `limit` | 1 a 200; 50 por defecto |
| `cursor` | El `pagination.nextCursor` de la página anterior; no junto con `page` |

Responde `200` en HAL: `data`, las traducciones de la página; `pagination`, con `page`, `limit`, `hasNext`, `hasPrev`, y `total` y `totalPages` por página o `nextCursor` por cursor (una lista leída por cursor no se cuenta); y `_links`, con `self`, `first`, `last`, `prev` y `next` por página, o `self` y `next` por cursor. `page` junto con `cursor` responde `400 invalid_request`.

### `GET /v1/translations/{uuid}`

Responde `200` con la traducción, o `404 not_found`. Sus campos se describen en [Seguir y cancelar](page:guides/follow-and-cancel).

### `DELETE /v1/translations/{uuid}`

Responde `202` con la traducción en el estado `canceled`. Se cancelan los idiomas abiertos, se retiran los trabajos aún en cola, su plan incluido, y se borran el contenido, los textos de los bloques y todos los resultados. Una traducción que ya ha terminado (`completed`, `partially_completed`, `failed` o `canceled`) recibe `202` tal como está, sin cambios y con sus resultados. `404 not_found` cuando no existe o no es suya, también con `translations:read_all`, que lee las traducciones de otros pero nunca las cancela.

### `GET /v1/translations/{uuid}/targets/{language}/result`

| Parámetro | Significado |
|---|---|
| `format` | `json` (valor predeterminado), `vtt`, `srt` o `text` |

| Respuesta | Cuándo |
|---|---|
| `200` | El resultado: JSON, WebVTT (`text/vtt`), SubRip (`application/x-subrip`), texto plano o el documento con su propio tipo de contenido |
| `404 not_found` | La traducción o el idioma no existen, o la traducción no es suya |
| `409 result_not_ready` | El idioma no está `done` |
| `410 result_expired` | El resultado superó `RESULT_RETENTION_HOURS`: desde su `expires_at`, aunque aún no se haya borrado |
| `410 result_canceled` | La traducción se canceló antes de terminar |
| `410 result_failed` | Este idioma ha fallado y no tiene resultado |
| `422 format_unsupported` | `vtt` o `srt` para textos sueltos o un documento |

Véase [Leer el resultado](page:guides/read-the-result).

## Traducir al momento

| Método y ruta | Ámbito | Qué hace |
|---|---|---|
| `POST /v1/translate` | `translations:write` | Traduce textos sueltos cortos mientras la llamada espera, y no guarda nada |

| Campo | Obligatorio | Significado |
|---|---|---|
| `source_language` | Sí | El idioma de todos los textos |
| `target_language` | Sí | El idioma al que traducir |
| `texts` | Sí | Al menos un texto; como máximo `IMMEDIATE_MAX_TEXTS` textos y `IMMEDIATE_MAX_CHARACTERS` caracteres en total |

| Respuesta | Cuándo |
|---|---|
| `200` | `source_language`, `target_language`, `texts` traducidos en el mismo orden y `route` con `model` y `score`. El modelo es `copy` cuando los dos idiomas son el mismo |
| `422 content_too_large` | Se superan los límites |
| `422 pair_unsupported` | No hay ruta para el par |
| `422 translation_broken` | Todos los textos salieron rotos; un texto que sale roto solo vuelve vacío |
| `503 engine_busy` | Todas las ranuras del motor están ocupadas; vuelva a intentarlo al cabo de unos segundos |
| `503 engine_unavailable` | El motor no responde |

Véase [Traducir textos cortos al momento](page:guides/translate-texts-now).

## Motor

| Método y ruta | Ámbito | Qué hace |
|---|---|---|
| `GET /v1/routes` | `translations:read` | Todos los pares que traduce el servicio, con el modelo y la puntuación de su ruta |
| `GET /v1/languages` | `translations:read` | Todos los idiomas, en orden alfabético, con los idiomas a los que traducen |
| `GET /v1/operations/engine` | `operations:read` | La capacidad del motor: núcleos, ranuras, ranuras libres, hilos por ranura, lote en tokens, presupuesto de memoria, el modelo elegido, los idiomas y los modelos cargados |

Responden `503 engine_unavailable` cuando la API no llega al motor. `GET /v1/routes` responde `items`, cada uno con `source`, `target`, `model` y `score`; `GET /v1/languages` responde `items`, cada uno con `language` y `targets`. Véanse [Rutas y modelos](page:concepts/routes-and-models) y [Bloques y capacidad](page:concepts/blocks-and-capacity).

## Contratos

| Método y ruta | Ámbito | Qué hace |
|---|---|---|
| `GET /v1/openapi.json`, `GET /v1/openapi.yaml` | `translations:read` | El contrato de esta API HTTP (OpenAPI 3.1), en JSON o en YAML |
| `GET /v1/asyncapi.json`, `GET /v1/asyncapi.yaml` | `translations:read` | El contrato de los mensajes del servicio (AsyncAPI 3.0): las órdenes que atiende y los eventos que publica |

El servicio sirve sus propios contratos, para que un cliente, una pasarela o un portal de documentación los lea del despliegue al que va a llamar. Son los ficheros que se guardan en `docs/api` del repositorio. El `servers` del documento OpenAPI es la dirección de este despliegue (`PUBLIC_BASE_URL`), de modo que una herramienta que lo cargue llama al servicio del que lo leyó. Quien puede leer del servicio puede leer sus contratos. Las rutas responden `404` cuando el despliegue no lleva los documentos (`CONTRACTS_DIR`).

## Operación

| Método y ruta | Ámbito | Qué hace |
|---|---|---|
| `GET /v1/operations/queue` | `operations:read` | El trabajo en espera y en curso, por tipo de trabajo |
| `GET /v1/operations/metrics` | `operations:read` | Las cifras de la última hora: mensajería, cola y llamadas al motor. Con `Accept: text/plain`, en el formato de texto de Prometheus |
| `GET /health/live` | Ninguno | `200` mientras el proceso se ejecuta |
| `GET /health/ready` | Ninguno | `200` cuando la base de datos responde, `503` cuando no responde |

Véase [Operación](page:guides/operations).

## Respuestas comunes a todas las rutas

| Respuesta | Cuándo |
|---|---|
| `400 invalid_request` | Un cuerpo, una ruta o una consulta no cumple el contrato, un parámetro de consulta que la ruta no admite o un `cursor` que el servicio no escribió; `detail` da el primer problema |
| `401 unauthorized` | No hay una credencial válida |
| `403 insufficient_scope` | A la credencial le falta el ámbito de la ruta |
| `413 payload_too_large` | El cuerpo supera `BODY_LIMIT_BYTES` |
| `415 unsupported_media_type` | El cuerpo no se envía como `application/json` |
| `429 rate_limited` | Demasiadas llamadas desde esta identidad, o demasiadas autenticaciones fallidas desde esta dirección |
| `500 internal_error` | Un error inesperado; se escribe en el registro de la API |
