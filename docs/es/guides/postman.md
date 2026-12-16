---
title: Postman
summary: Cómo llamar al servicio desde Postman con la colección del repositorio, fijando la dirección y la clave como variables de la colección, y qué hace y qué responde cada carpeta y cada petición.
order: 100
---

Postman es una aplicación de escritorio y web para enviar peticiones HTTP a mano. El repositorio incluye una *colección* lista para usar, un grupo guardado de peticiones, generada a partir del documento OpenAPI del servicio. Esta guía la importa y recorre las peticiones principales. Una *variable de colección* es un valor que puede usar cualquier petición de la colección, y se escribe `{{name}}`.

## Qué necesita

| Qué | Dónde obtenerlo |
|---|---|
| La colección | [Colección de Postman](asset:postman/translation-service.postman_collection.json), o `docs/_assets/postman/translation-service.postman_collection.json` en el repositorio |
| La dirección del servicio | En una instalación local, `http://localhost:3000` |
| Una clave de servicio | Véase [Autenticación](page:guides/authentication). Para todas las peticiones de esta guía necesita `translations:read`, `translations:write` y `operations:read` |

La colección la escribe `tools/build-postman.mjs` a partir de `docs/api/openapi.yaml`, y las comprobaciones del repositorio fallan cuando no coincide con el contrato. Contiene una carpeta por grupo de operaciones del contrato, una petición por operación y por cuerpo de ejemplo, y todas las respuestas de ejemplo del contrato guardadas con su petición.

## 1. Importar la colección

1. En Postman, elija **Import**.
2. Seleccione el archivo `translation-service.postman_collection.json`.

Postman crea la colección «Translation service API».

## 2. Fijar la dirección y la clave

Abra la colección y vaya a su pestaña **Variables**:

| Variable | Valor | Significado |
|---|---|---|
| `baseUrl` | `http://localhost:3000`, o la dirección de su despliegue | Dónde responde la API. Todas las peticiones empiezan por `{{baseUrl}}` |
| `key` | Su clave de servicio, `svk_…`, o un token | Vacía en el archivo. Mantenga su valor fuera de los espacios de trabajo compartidos |

La colección ya usa la autorización **Bearer Token** con `{{key}}` como token, y todas las peticiones la heredan. Las dos peticiones de estado de salud están marcadas para no enviar ninguna credencial.

## 3. Las carpetas y las peticiones

| Carpeta | Petición | Llamada | Ámbito |
|---|---|---|---|
| `translations` | Ask for a translation | `POST /v1/translations`, con segmentos con tiempos a dos idiomas | `translations:write` |
| `translations` | Ask for a translation (A Markdown document) | `POST /v1/translations`, con un documento Markdown | `translations:write` |
| `translations` | Ask for a translation (Loose texts) | `POST /v1/translations`, con textos sueltos | `translations:write` |
| `translations` | List translations, newest first | `GET /v1/translations` | `translations:read` |
| `translations` | Read a translation: status, history and the state of each target language | `GET /v1/translations/:uuid` | `translations:read` |
| `translations` | Cancel a translation and erase what is left of it | `DELETE /v1/translations/:uuid` | `translations:write` |
| `translations` | Read the result of one target language | `GET /v1/translations/:uuid/targets/:language/result` | `translations:read` |
| `immediate` | Translate short loose texts at once | `POST /v1/translate` | `translations:write` |
| `engine` | Every pair the service translates, with the model and the score of its route | `GET /v1/routes` | `translations:read` |
| `engine` | The languages the service translates, each with the languages it translates into | `GET /v1/languages` | `translations:read` |
| `engine` | The capacity of the translation engine: slots, threads, batch size, memory and models | `GET /v1/operations/engine` | `operations:read` |
| `contracts` | The contract of this HTTP API, as JSON | `GET /v1/openapi.json` | `translations:read` |
| `contracts` | The contract of this HTTP API, as YAML | `GET /v1/openapi.yaml` | `translations:read` |
| `contracts` | The contract of the messages of the service, as JSON | `GET /v1/asyncapi.json` | `translations:read` |
| `contracts` | The contract of the messages of the service, as YAML | `GET /v1/asyncapi.yaml` | `translations:read` |
| `operations` | Work waiting and in progress, by job type | `GET /v1/operations/queue` | `operations:read` |
| `operations` | Metrics of the service | `GET /v1/operations/metrics` | `operations:read` |
| `operations` | The process is up | `GET /health/live` | Ninguno |
| `operations` | The process can serve | `GET /health/ready` | Ninguno |

Cada petición muestra en su descripción lo que hace y el ámbito que necesita. Los ejemplos de respuestas del contrato están guardados bajo cada petición, como `201 queued` o `409 notReady`: ábralos para ver cómo es una respuesta antes de enviar nada.

## 4. Comprobar la conexión

Envíe **The process can serve**. No necesita clave:

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Después, envíe **The capacity of the translation engine…**. Un `200` con las ranuras y los modelos confirma que la clave funciona y que la API llega al motor. Un `401` significa que la variable `key` está vacía o es incorrecta; un `503` con `engine_unavailable`, que el motor no responde.

## 5. Traducir al momento

Abra **Translate short loose texts at once**. Su cuerpo es:

```json
{ "source_language": "es", "target_language": "en", "texts": ["Guardar", "Cancelar"] }
```

Envíela. La respuesta es `200`, con los textos traducidos en el mismo orden y la ruta que los ha traducido. Cambie los textos y los idiomas para probar otros.

## 6. Pedir una traducción

Abra **Ask for a translation**. Su cuerpo es el ejemplo de segmentos con tiempos del contrato, con un `request.uuid` fijo:

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01", "priority": "normal" },
  "source_language": "es",
  "target_languages": ["en", "fr"],
  "content": {
    "type": "segments",
    "items": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
    ]
  }
}
```

La primera vez, la respuesta es `201 Created`, con la solicitud en el estado `queued`. Enviarla de nuevo responde `200` con la misma solicitud y no crea trabajo nuevo. Para pedir una traducción nueva, sustituya el `uuid` por `{{$guid}}`, que Postman rellena con un uuid nuevo en cada envío, o elimine `request.uuid` y deje que el servicio cree uno.

Las otras dos peticiones del mismo nombre envían un documento Markdown y textos sueltos. No tienen `request.uuid`, así que cada envío crea una traducción nueva.

## 7. Seguirla y leer el resultado

Abra **Read a translation…**. En la pestaña **Params**, la variable de ruta `uuid` contiene el uuid del ejemplo; cámbiela por el `uuid` de su traducción. Envíela cada pocos segundos hasta que `status` sea `completed`, `partially_completed`, `failed` o `canceled`. Para no copiar el uuid en cada petición, añada una variable de colección `uuid` y escriba `{{uuid}}` como valor de la variable de ruta.

Después, abra **Read the result of one target language**. Fije las variables de ruta `uuid` y `language` (`en` en el ejemplo). El parámetro de consulta `format` está presente pero desactivado: márquelo y elija `json`, `vtt`, `srt` o `text`. Sin él, la respuesta es JSON.

| Respuesta | Significado |
|---|---|
| `200` | El resultado |
| `409 result_not_ready` | El idioma aún no ha terminado |
| `410 result_expired`, `result_canceled`, `result_failed` | No hay resultado: superó su retención, la traducción se canceló o el idioma falló |
| `422 format_unsupported` | El formato no corresponde al tipo de contenido, como `vtt` para un documento |

## 8. Enumerar, cancelar y observar el servicio

**List translations, newest first** tiene cinco parámetros de consulta, `page`, `limit`, `cursor`, `status` y `reference`, todos desactivados y con valores de ejemplo. Marque solo los que use, nunca `page` junto con `cursor`, y fije sus valores: un valor de ejemplo que se deja marcado filtra la lista por ese valor, o la empieza en el lugar equivocado. La respuesta es HAL: `data`, `pagination` y `_links`.

**Cancel a translation…** responde `202` con la traducción en el estado `canceled`, y borra sus resultados.

| Petición | Muestra |
|---|---|
| **Every pair the service translates…** | Cada ruta con su modelo y su puntuación |
| **The languages the service translates…** | Cada idioma con los idiomas a los que traduce |
| **Work waiting and in progress, by job type** | Los trabajos por tipo y estado |
| **Metrics of the service** | Mensajes, cola y llamadas al motor en la última hora. Añada la cabecera `Accept: text/plain` para el formato de Prometheus |

## Importar en su lugar el documento OpenAPI

El documento OpenAPI puede importarse directamente: **Import**, después el archivo `docs/api/openapi.yaml` del repositorio o el [documento OpenAPI](asset:api/openapi.yaml), y elija crear una **Postman Collection**. Postman escribe entonces su propia colección; cómo nombra y agrupa las peticiones y si crea las variables depende de sus ajustes de importación. Cree las variables `baseUrl` y `key`, fije la autorización de la colección en **Bearer Token** con `{{key}}` y asegúrese de que todas las peticiones empiezan por `{{baseUrl}}`. La colección del repositorio ya tiene todo esto.

## Cuando una petición falla

| Respuesta | Causa | Qué hacer |
|---|---|---|
| `401 unauthorized` | La variable `key` está vacía o es incorrecta, o la petición no hereda la autorización | Revisar la variable y la pestaña **Authorization** |
| `403 insufficient_scope` | A la clave le falta el ámbito; `detail` lo indica | Usar una clave con ese ámbito |
| `400 invalid_request` | El cuerpo o un parámetro no cumple el contrato; `detail` indica el campo | Corregirlo |
| `404 not_found` | La variable de ruta `uuid` no es una traducción de esta clave | Revisar el `uuid` |
| `409 request_uuid_taken` | Otro solicitante ya usó el `request.uuid` del cuerpo | Usar un uuid nuevo |
| Sin respuesta | `baseUrl` es incorrecta o el servicio no está en marcha | Comprobar `baseUrl` con la petición de estado de salud |
