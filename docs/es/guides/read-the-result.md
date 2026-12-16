---
title: Leer el resultado
summary: Cómo leer el resultado de cada idioma de destino en todos los formatos, qué significa cada campo del resultado JSON, cuánto tiempo se conservan los resultados y cómo comprobar que un resultado ha llegado completo.
order: 50
---

Cada idioma de destino de una solicitud tiene su propio resultado, que existe en cuanto ese idioma está `done`. Esta guía lo lee en cada formato y lo comprueba.

## La llamada

```text
GET /v1/translations/{uuid}/targets/{language}/result?format=json|vtt|srt|text
```

Necesita el ámbito `translations:read`, y la solicitud debe ser suya, salvo que tenga `translations:read_all`.

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/targets/en/result"
```

## Formatos

| Tipo de contenido | `json` | `vtt` | `srt` | `text` |
|---|---|---|---|---|
| `segments` | Sí | WebVTT | SubRip | Un segmento por línea, sin tiempos |
| `texts` | Sí | No | No | Un texto por línea |
| `document` | Sí | No | No | El documento, con el tipo de contenido de su formato |

`json` es el valor predeterminado. Un formato que no corresponde al tipo de contenido responde `422 format_unsupported`.

## El resultado JSON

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

| Campo | Significado |
|---|---|
| `request.uuid`, `request.reference` | La solicitud y su referencia, si tenía una |
| `target.language` | El idioma de destino |
| `target.routes` | Las rutas usadas: una por cada idioma de origen que se ha traducido, con el modelo y su puntuación |
| `target.copied` | Fragmentos que ya estaban en el idioma de destino, copiados tal como estaban |
| `target.untranslated` | Fragmentos en un idioma sin ruta al idioma de destino, dejados tal como estaban |
| `target.review` | Fragmentos que quedaron sin traducir, para revisar, `[{index, reason: "broken"}]`: vacíos, o el original cuando es una sola palabra corta. Revíselos antes de publicar el resultado |
| `target.item_count` | Elementos del contenido; 1 en un documento |
| `target.sha256` | La huella del contenido; véase más abajo |
| `target.bytes` | El tamaño, en bytes, de lo que cubre la huella |
| `target.content` | El contenido traducido, del mismo tipo que el pedido. Un elemento que se deja en otro idioma lleva `language` |
| `metrics.compute_ms` | El tiempo que el motor ha dedicado a los bloques de este idioma, en milisegundos |
| `expires_at` | Cuándo se borrará el resultado |

## Cuánto tiempo se conserva un resultado

Un resultado se conserva `RESULT_RETENTION_HOURS` después de terminar su idioma: 168 horas, siete días, por defecto. Después se borra. La propia solicitud, sin su contenido ni sus resultados, se conserva `RETENTION_REQUEST_DAYS` después de terminar (30 días por defecto).

| Respuesta | Significado |
|---|---|
| `200` | El resultado |
| `404 not_found` | La solicitud no existe, no es suya o no tiene ese idioma de destino |
| `409 result_not_ready` | El idioma aún no está `done`: está pendiente, traduciéndose, ensamblándose, ha fallado o se ha cancelado. `detail` indica su estado |
| `410 result_expired` | El idioma terminó, pero su resultado superó su retención y se ha borrado |
| `410 result_canceled` | La traducción se canceló antes de terminar; sus resultados se han borrado |
| `410 result_failed` | El idioma ha fallado; lea su `failure` |
| `422 format_unsupported` | El formato no corresponde al tipo de contenido |

Copie los resultados que quiera conservar antes de `expires_at`. Con el bus de mensajes, el contenido completo llega en el evento `translation_completed` y no necesita leerlo de la API; véase [Eventos y órdenes](page:guides/events-and-orders).

## Comprobar la huella

`sha256` permite comprobar que lo recibido es el contenido completo y sin cambios. Se calcula así:

| Tipo de contenido | El SHA-256, en hexadecimal, de |
|---|---|
| `texts`, `segments` | El JSON de la lista de elementos, en UTF-8, sin espacios, con las claves de cada elemento en el orden `start_ms`, `end_ms`, `text`, `language`, solo las presentes |
| `document` | El texto del documento, en UTF-8 |

En el ejemplo anterior, el JSON canónico de los elementos es:

```json
[{"start_ms":1200,"end_ms":4380,"text":"Welcome to the first session of the course."},{"start_ms":8400,"end_ms":11900,"text":"Let us start with the reading list."}]
```

Ocupa 164 bytes, el valor de `bytes`, y su SHA-256 es el valor de `sha256`. En Node.js:

```javascript
import { createHash } from "node:crypto";

const canonical = (item) => ({
  ...("start_ms" in item ? { start_ms: item.start_ms, end_ms: item.end_ms } : {}),
  text: item.text,
  ...(item.language === undefined ? {} : { language: item.language }),
});
const data = content.type === "document" ? content.text : JSON.stringify(content.items.map(canonical));
const ok = createHash("sha256").update(data).digest("hex") === target.sha256;
```

La misma comprobación se aplica a las partes de un contenido que llega en varios eventos, una vez unidas.
