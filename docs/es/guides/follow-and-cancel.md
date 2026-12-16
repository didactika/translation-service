---
title: Seguir y cancelar
summary: Cómo seguir una traducción y cada uno de sus idiomas, enumerar sus traducciones por estado o por referencia, recorrerlas por páginas y cancelar una traducción o borrar lo que queda de ella.
order: 60
---

Una traducción guardada puede leerse en cualquier momento mientras se trabaja y después de terminar, hasta que vence su retención. Esta guía lee una traducción, enumera muchas y cancela.

## Leer una traducción

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

Necesita `translations:read`. La respuesta describe la solicitud y cada idioma de destino:

| Campo | Significado |
|---|---|
| `uuid` | El `request.uuid` |
| `reference` | Su referencia, o `null` |
| `priority` | `high`, `normal` o `low` |
| `source` | `api` u `order`: cómo llegó la solicitud |
| `status` | `queued`, `planning`, `translating`, `completed` (todos los idiomas hechos), `partially_completed` (unos hechos, otros fallidos), `failed` (ninguno hecho) o `canceled` |
| `waiting_for` | Qué espera una traducción abierta aparte de su propio trabajo: `none`, `engine_capacity` (el motor está lleno o cargando un modelo) o `engine_unavailable` (el motor no responde) |
| `source_language` | El idioma principal |
| `kind` | `texts`, `segments` o `document` |
| `units` | Fragmentos de texto que hay que traducir en el contenido |
| `characters` | Caracteres de esos fragmentos |
| `targets` | Una entrada por idioma de destino, en orden alfabético |
| `failure` | Por qué ha fallado la solicitud entera, o `null`; siempre presente cuando `status` es `failed` |
| `history` | Cada estado por el que ha pasado la solicitud, con el momento, según el reloj de la base de datos, y un `reason` cuando lo hay |
| `created_at` | Cuándo se guardó |
| `started_at` | Cuándo empezó su primer bloque, o `null` |
| `finished_at` | Cuándo terminó, o `null` |

Cada entrada de `targets`:

| Campo | Significado |
|---|---|
| `language` | El idioma de destino |
| `status` | `pending`, `translating`, `assembling`, `done`, `failed` o `canceled` |
| `blocks.total`, `blocks.done` | Los bloques de este idioma y cuántos están traducidos |
| `copied`, `untranslated` | Fragmentos copiados porque ya están en este idioma, y fragmentos que se dejan en un idioma sin ruta a él |
| `review` | Fragmentos que quedaron sin traducir porque todas sus traducciones salieron rotas: `[{index, reason}]`, donde `index` es su posición en el contenido enviado y `reason` es `broken`. Vacío cuando se tradujeron todos |
| `routes` | Las rutas usadas, una por cada idioma de origen traducido |
| `failure` | Por qué ha fallado este idioma, o `null` |
| `finished_at` | Cuándo terminó este idioma, o `null` |

Un `failure` tiene cuatro campos:

```json
{ "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
```

`reason_code` es uno de los códigos de [Errores](page:reference/errors); `retryable` indica si volver a pedirla, con un `request.uuid` nuevo, puede funcionar; `attempts` es cuántas veces se intentó el trabajo.

### Con qué frecuencia preguntar

Una consulta cada pocos segundos es suficiente. La mayor parte del tiempo se dedica a los bloques, y `blocks.done` de `blocks.total` indica el avance de cada idioma. Un idioma está listo para leerse cuando está `done`, aunque otros sigan trabajando. Para no tener que preguntar, escuche los eventos del bus de mensajes; véase [Eventos y órdenes](page:guides/events-and-orders).

## Enumerar traducciones

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations?status=completed&reference=course-2026/unit-01&limit=50"
```

| Parámetro | Significado |
|---|---|
| `status` | Solo las traducciones en este estado |
| `reference` | Solo las traducciones con este `request.reference`, exacto |
| `page` | La página, desde 1; 1 por defecto |
| `limit` | El tamaño de la página, de 1 a 200; 50 por defecto |
| `cursor` | El `pagination.nextCursor` de la página anterior, para leer por cursor en lugar de por página |

Las más recientes aparecen primero. La respuesta es HAL, como la escribe @didactika/prisma-autoread: `data`, cada uno una traducción como la anterior; `pagination` (`page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrev`); y `_links`. Siga `_links.next` hasta que desaparezca, o pida cualquier página con `page`; los enlaces conservan los filtros.

Para leer una lista que sigue creciendo sin saltarse ni repetir traducciones, léala por cursor: envíe `cursor` en lugar de `page` (vacío en la primera llamada), y la respuesta trae `pagination.nextCursor` y un enlace `next` hasta la última página. Una lista leída por cursor se lee por clave y no se cuenta: `pagination` no trae `total` ni `totalPages`, y cada página cuesta lo mismo por larga que sea la lista. `page` junto con `cursor` responde `400`.

```json
{
  "data": [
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
        { "language": "en", "status": "done", "blocks": { "total": 1, "done": 1 }, "copied": 1, "untranslated": 0, "review": [], "routes": [{ "source": "es", "model": "from_romance", "score": null }], "failure": null, "finished_at": "2026-12-11T09:00:04.210Z" }
      ],
      "failure": null,
      "history": [{ "status": "queued", "at": "2026-12-11T09:00:01.000Z" }, { "status": "completed", "at": "2026-12-11T09:00:04.210Z" }],
      "created_at": "2026-12-11T09:00:01.000Z",
      "started_at": "2026-12-11T09:00:01.400Z",
      "finished_at": "2026-12-11T09:00:04.210Z"
    }
  ],
  "pagination": { "page": 1, "limit": 50, "total": 1, "totalPages": 1, "hasNext": false, "hasPrev": false },
  "_links": {
    "self": { "href": "https://translation.example.org/v1/translations?status=completed&reference=course-2026/unit-01&limit=50" },
    "first": { "href": "https://translation.example.org/v1/translations?status=completed&reference=course-2026/unit-01&page=1&limit=50" },
    "last": { "href": "https://translation.example.org/v1/translations?status=completed&reference=course-2026/unit-01&page=1&limit=50" }
  }
}
```

Solo ve sus propias traducciones, salvo que su credencial tenga `translations:read_all`.

## Cancelar

```bash
curl -H "authorization: Bearer svk_ingest.…" -X DELETE \
  https://translation.example.org/v1/translations/ec786b8e-9100-44af-aea7-63057c93d17b
```

Necesita `translations:write`. La respuesta es `202 Accepted`, con la traducción en el estado `canceled`:

```json
{
  "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b",
  "reference": "example-100002",
  "priority": "low",
  "source": "api",
  "status": "canceled",
  "source_language": "es",
  "kind": "document",
  "units": 120,
  "characters": 18240,
  "targets": [
    { "language": "en", "status": "canceled", "blocks": { "total": 1, "done": 0 }, "copied": 0, "untranslated": 0, "review": [], "routes": [{ "source": "es", "model": "from_romance", "score": null }], "failure": null, "finished_at": "2026-12-11T09:03:10.000Z" }
  ],
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:02:00.000Z" },
    { "status": "planning", "at": "2026-12-11T09:02:00.100Z" },
    { "status": "translating", "at": "2026-12-11T09:02:00.300Z" },
    { "status": "canceled", "at": "2026-12-11T09:03:10.000Z", "reason": "canceled" }
  ],
  "created_at": "2026-12-11T09:02:00.000Z",
  "started_at": null,
  "finished_at": "2026-12-11T09:03:10.000Z"
}
```

Lo que hace una cancelación:

- los idiomas aún abiertos pasan a `canceled`, y su plan y los bloques aún en cola se retiran y no se ejecutan nunca;
- el contenido, los textos de los bloques y todos los resultados de la solicitud se borran de inmediato, también los de los idiomas que ya habían terminado;
- se publica el evento `translation_canceled`.

Solo se cancela una traducción que aún está en `queued`, `planning` o `translating`. Una que ya ha terminado (`completed`, `partially_completed`, `failed` o `canceled`) no cambia y conserva sus resultados hasta su retención: la respuesta es `202` con la traducción tal como está. Leer un resultado de una traducción cancelada responde `410 result_canceled`.

La orden `cancel_translation` hace lo mismo a través del bus de mensajes; véase [Eventos y órdenes](page:guides/events-and-orders).

## Cuando falla

| Respuesta | Causa |
|---|---|
| `400 invalid_request` | El `uuid` de la ruta no es un uuid, o un parámetro de la lista es incorrecto |
| `404 not_found` | La traducción no existe o pertenece a otro solicitante |
| `403 insufficient_scope` | Leer necesita `translations:read`; cancelar necesita `translations:write` |
