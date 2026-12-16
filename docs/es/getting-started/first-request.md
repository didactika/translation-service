---
title: Primera solicitud
summary: Desde cero hasta un resultado traducido, con curl, una clave de servicio, un texto corto traducido al momento y unos segmentos con tiempos traducidos a dos idiomas.
order: 30
---

Esta página va de un servicio instalado a un resultado traducido. Usa curl y supone que el servicio de [Instalación](page:getting-started/installation) se ejecuta en `http://localhost:3000`. En otro despliegue, sustituya la dirección, por ejemplo por `https://translation.example.org`.

## 1. Disponer de una clave

Todas las llamadas, salvo las rutas de estado de salud, necesitan una credencial en la cabecera `Authorization`. Cree una clave de servicio con los ámbitos `translations:read`, `translations:write` y `operations:read`, como en [Instalación](page:getting-started/installation), y guárdela en dos variables del intérprete de órdenes:

```bash
export TL=http://localhost:3000
export AUTH="authorization: Bearer svk_admin.…"
```

Compruebe que la clave funciona y que el motor responde:

```bash
curl -H "$AUTH" $TL/v1/operations/engine
```

Un `200` con las ranuras y los modelos del motor significa que puede continuar. Un `401` significa que la clave es incorrecta; un `403`, que le falta `operations:read`.

## 2. Traducir dos palabras al momento

Para unos pocos textos cortos, `POST /v1/translate` responde en la misma llamada y no guarda nada:

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translate -d '{
  "source_language": "es", "target_language": "en", "texts": ["Guardar", "Cancelar"]
}'
```

```json
{
  "source_language": "es",
  "target_language": "en",
  "texts": ["Save", "Cancel"],
  "route": { "model": "from_romance", "score": null }
}
```

Los textos vuelven en el mismo orden. `route` indica el modelo que los ha traducido. Con el modelo predeterminado, del español al inglés traduce el modelo que el motor llama `from_romance`, y su ruta no tiene puntuación (`null`). [Rutas y modelos](page:concepts/routes-and-models) explica ambas cosas.

## 3. Pedir una traducción

Todo lo que sea mayor pasa por `POST /v1/translations`: el servicio guarda la solicitud, trabaja en ella en segundo plano y conserva el resultado. Esta solicitud pide dos segmentos con tiempos en inglés y en francés. El segundo segmento ya está en inglés, y lo indica con `language`:

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translations -d '{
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
}'
```

| Campo | Significado |
|---|---|
| `request.uuid` | Su identificador de la solicitud. Si lo omite, el servicio crea uno. Volver a pedir con el mismo `uuid` no crea trabajo nuevo |
| `request.reference` | Un texto libre suyo, de hasta 200 caracteres, que se devuelve sin cambios. Sin secretos ni datos personales |
| `request.priority` | `high`, `normal` (el valor predeterminado) o `low`: el orden en que la cola toma el trabajo |
| `source_language` | El idioma principal: el de todo fragmento que no indica el suyo |
| `target_languages` | Los idiomas a los que traducir, 20 como máximo por defecto |
| `content` | El contenido: aquí, segmentos con tiempos |

La respuesta es `201 Created`, con la solicitud en el estado `queued` y una entrada por idioma de destino:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "course-2026/unit-01",
  "priority": "normal",
  "source": "api",
  "status": "queued",
  "source_language": "es",
  "kind": "segments",
  "units": 2,
  "characters": 77,
  "targets": [
    { "language": "en", "status": "pending", "blocks": { "total": 0, "done": 0 }, "copied": 0, "untranslated": 0, "review": [], "routes": [], "failure": null, "finished_at": null },
    { "language": "fr", "status": "pending", "blocks": { "total": 0, "done": 0 }, "copied": 0, "untranslated": 0, "review": [], "routes": [], "failure": null, "finished_at": null }
  ],
  "failure": null,
  "history": [{ "status": "queued", "at": "2026-12-11T09:00:01.000Z" }],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": null,
  "finished_at": null
}
```

`units` es el número de fragmentos que hay que traducir, y `characters`, los caracteres que contienen.

## 4. Seguirla

```bash
curl -H "$AUTH" $TL/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

La solicitud pasa por `queued`, `planning` y `translating`, y termina en `completed`, `partially_completed`, `failed` o `canceled`. Cada idioma de destino pasa por `pending`, `translating` y `assembling`, y termina en `done`, `failed` o `canceled`. Vuelva a preguntar cada pocos segundos hasta que la solicitud termine. Una vez completada:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "course-2026/unit-01",
  "priority": "normal",
  "source": "api",
  "status": "completed",
  "source_language": "es",
  "kind": "segments",
  "units": 2,
  "characters": 77,
  "targets": [
    { "language": "en", "status": "done", "blocks": { "total": 1, "done": 1 }, "copied": 1, "untranslated": 0, "review": [], "routes": [{ "source": "es", "model": "from_romance", "score": null }], "failure": null, "finished_at": "2026-12-11T09:00:04.210Z" },
    { "language": "fr", "status": "done", "blocks": { "total": 2, "done": 2 }, "copied": 0, "untranslated": 0, "review": [], "routes": [{ "source": "en", "model": "to_romance", "score": null }, { "source": "es", "model": "to_romance", "score": null }], "failure": null, "finished_at": "2026-12-11T09:00:04.980Z" }
  ],
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "planning", "at": "2026-12-11T09:00:01.100Z" },
    { "status": "translating", "at": "2026-12-11T09:00:01.300Z" },
    { "status": "completed", "at": "2026-12-11T09:00:04.980Z" }
  ],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": "2026-12-11T09:00:01.400Z",
  "finished_at": "2026-12-11T09:00:04.980Z"
}
```

Cada idioma se ha trabajado por separado:

- Al inglés, el primer segmento se ha traducido desde el español y el segundo, que ya estaba en inglés, se ha copiado (`copied: 1`): un bloque.
- Al francés, se han traducido los dos segmentos, cada uno desde su propio idioma: el primero desde el español y el segundo desde el inglés. Los fragmentos de idiomas distintos van en bloques distintos, así que ha habido dos, y dos rutas.

## 5. Leer el resultado

```bash
curl -H "$AUTH" "$TL/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/targets/en/result?format=vtt"
```

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Welcome to the first session of the course.

00:00:08.400 --> 00:00:11.900
Let us start with the reading list.
```

Los segmentos conservan sus tiempos. Sin `format`, o con `format=json`, la respuesta es el resultado completo con su huella:

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "target": {
    "language": "en",
    "routes": [{ "source": "es", "model": "from_romance", "score": null }],
    "copied": 1,
    "untranslated": 0,
    "review": [],
    "item_count": 2,
    "sha256": "91aba74923a6ef5c5c6c4d173cf5ea13d4963a26624b8de4bb006a99bf7bb59e",
    "bytes": 164,
    "content": {
      "type": "segments",
      "items": [
        { "start_ms": 1200, "end_ms": 4380, "text": "Welcome to the first session of the course." },
        { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list." }
      ]
    }
  },
  "metrics": { "compute_ms": 412 },
  "expires_at": "2026-12-18T09:00:04.210Z"
}
```

El resultado se conserva hasta `expires_at`, por defecto siete días después de que el idioma haya terminado. Pasado ese plazo, la misma llamada responde `410 result_expired`.

## Qué puede fallar

| Respuesta | Causa | Qué hacer |
|---|---|---|
| `400 invalid_request` | El cuerpo no cumple el contrato; `detail` indica el campo. También se rechazan los campos que no están en el contrato | Corregir el cuerpo |
| `422 content_too_large` | Demasiados fragmentos, caracteres o idiomas de destino, o demasiado contenido para `POST /v1/translate` | Dividir el contenido o usar `POST /v1/translations` |
| `409 result_not_ready` | El idioma aún no ha terminado | Esperar y volver a preguntar |
| Un idioma de destino `failed` con `pair_unsupported` | Ninguna ruta traduce el idioma principal a ese idioma | Nada: los demás idiomas continúan. Véase [Elegir un modelo](page:guides/choose-a-model) |
| `503 engine_busy` en `POST /v1/translate` | Todas las ranuras del motor están ocupadas | Volver a intentarlo al cabo de unos segundos |

## Siguientes pasos

- [Traducir segmentos con tiempos](page:guides/translate-timed-segments) y [Traducir un documento](page:guides/translate-a-document) para cada tipo de contenido.
- [Leer el resultado](page:guides/read-the-result) para todos los formatos y la huella.
- [Eventos y órdenes](page:guides/events-and-orders) para recibir el resultado en el bus de mensajes en lugar de pedirlo.
