---
title: Traducir segmentos con tiempos
summary: Cómo traducir segmentos con tiempos a uno o varios idiomas de modo que cada segmento conserve sus tiempos, también los segmentos en otros idiomas, y cómo obtener el resultado en WebVTT o SubRip.
order: 30
---

Esta guía traduce a otros idiomas segmentos con tiempos, fragmentos de texto ligados cada uno a un intervalo de tiempo. El resultado tiene los mismos segmentos, con los mismos tiempos, en cada idioma de destino. Para entender cómo mantiene el motor en su sitio las palabras de cada segmento, lea [Segmentos y alineación](page:concepts/segments-and-alignment).

## Qué necesita

- Una credencial con los ámbitos `translations:write` y `translations:read`.
- Los segmentos, cada uno con su inicio y su final en milisegundos. El servicio recibe los segmentos en JSON; si tiene un archivo WebVTT o SubRip, convierta cada entrada en un segmento.

## 1. Pedir la traducción

Envíe todos los segmentos del archivo en una sola solicitud, en su orden. El motor une los segmentos vecinos en frases, y solo puede hacerlo si tiene los segmentos que rodean a cada uno.

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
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

| Campo de un segmento | Significado |
|---|---|
| `start_ms`, `end_ms` | Cuándo empieza y termina el segmento, en milisegundos enteros desde 0. `end_ms` no puede ser anterior a `start_ms` |
| `text` | El texto del segmento |
| `language` | Solo cuando el segmento no está en `source_language` |

La respuesta es `201 Created`, con la solicitud en el estado `queued`. Guarde el `uuid`: lo necesita para seguir la solicitud y leer los resultados. Enviar de nuevo el mismo cuerpo responde `200` con la misma solicitud y no crea trabajo nuevo.

Elija la `priority` según la urgencia: el trabajo `high` se toma antes que el `normal`, y el `normal` antes que el `low`.

## 2. Segmentos en otros idiomas

Una serie de segmentos puede contener pasajes en otro idioma, como una cita. Marque cada uno de esos segmentos con su `language`. Para cada idioma de destino:

- un segmento que ya está en el idioma de destino se copia;
- un segmento en un idioma con una ruta al idioma de destino se traduce desde su propio idioma;
- un segmento en un idioma sin ruta al idioma de destino se deja tal cual y conserva su `language` en el resultado.

Por ejemplo, con el modelo predeterminado, un archivo en español con un segmento en alemán traducido al inglés: el segmento en alemán no tiene ruta al inglés, así que se deja en alemán y se cuenta en `untranslated`. En la forma WebVTT del resultado se marca con un `<lang>`:

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Welcome to the first session of the course.

00:00:05.000 --> 00:00:07.100
<lang de>Guten Morgen.</lang>
```

La solicitud se completa igualmente. Solo cuando ninguna ruta traduce el idioma principal a un idioma de destino falla ese idioma, con `pair_unsupported`.

## 3. Seguirla

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

Cada entrada de `targets` indica el avance de su idioma: `blocks.done` de `blocks.total` y, después, `done`. Puede leer el resultado de un idioma en cuanto ese idioma está `done`, aunque otros sigan trabajando. [Seguir y cancelar](page:guides/follow-and-cancel) describe todos los campos; con el bus de mensajes no hace falta preguntar, véase [Eventos y órdenes](page:guides/events-and-orders).

## 4. Leer los segmentos

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/targets/fr/result?format=srt"
```

| `format` | Tipo de contenido | Qué obtiene |
|---|---|---|
| `json` (valor predeterminado) | `application/json` | Los segmentos con sus tiempos, las rutas usadas y la huella |
| `vtt` | `text/vtt` | Un archivo WebVTT. Los segmentos que se dejan en otro idioma van envueltos en `<lang xx>`, y `&`, `<` y `>` se escapan |
| `srt` | `application/x-subrip` | Un archivo SubRip, numerado desde 1 |
| `text` | `text/plain` | El texto de cada segmento, uno por línea, sin tiempos |

Un resultado SubRip tiene este aspecto:

```text
1
00:00:01,200 --> 00:00:04,380
Bienvenue à la première session du cours.

2
00:00:08,400 --> 00:00:11,900
Commençons par la liste de lecture.
```

## Qué esperar

- El número de segmentos, su orden y sus tiempos son siempre los que usted envió.
- Una frase repartida en varios segmentos se traduce como una sola frase, y cada segmento recibe las palabras que proceden de sus propias palabras. Con el modelo predeterminado, el motor usa la atención del modelo; con NLLB-200 y M2M100 reparte por longitud, y una palabra puede acabar en el segmento siguiente.
- Una pausa de más de 800 milisegundos, o un segmento que termina una frase, empieza una frase nueva.
- Una frase de menos de 15 caracteres, como «Sí.», se une a la siguiente, o a la anterior al final, para que el modelo tenga más con lo que trabajar.

## Cuando falla

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `400 invalid_request` con `end_ms` en `detail` | Un segmento termina antes de empezar | Corregir los tiempos |
| `422 content_too_large` | Más de `MAX_UNITS` segmentos (50,000), más de `MAX_CHARACTERS` caracteres (5,000,000) o un segmento más largo que `UNIT_MAX_CHARACTERS` (20,000) | Dividir el archivo en varias solicitudes |
| Un idioma `failed` con `pair_unsupported` | Ninguna ruta traduce el idioma principal a ese idioma | Véase [Elegir un modelo](page:guides/choose-a-model) |
| Un idioma `failed` con `translation_broken` | El motor no ha podido traducir ninguna frase de un bloque | Revisar el texto de los segmentos de ese idioma, por ejemplo texto que no está escrito en ningún idioma |
| Un idioma está `done` con entradas en `review` | Esos segmentos salieron rotos dos veces y están vacíos en el resultado | Revisar el texto original de esos segmentos, por ejemplo una palabra repetida en bucle por la transcripción |
| `409 result_not_ready` | El idioma aún no está `done` | Esperar |
