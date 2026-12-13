---
title: Traducir un documento
summary: Cómo traducir un documento en texto plano, Markdown o HTML conservando su marcado, su código y sus enlaces, y cómo leerlo de nuevo en su propio formato.
order: 40
---

Esta guía traduce un documento completo. El servicio separa el texto del marcado, traduce solo el texto y vuelve a escribir el documento con el marcado como estaba. [Tipos de contenido](page:concepts/content-kinds) enumera exactamente lo que se conserva en cada formato.

## Qué necesita

- Una credencial con los ámbitos `translations:write` y `translations:read`.
- El documento como texto, en UTF-8, en uno de tres formatos: `plain`, `markdown` o `html`.

## 1. Pedir la traducción

Un documento Markdown al inglés:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
  "source_language": "es",
  "target_languages": ["en"],
  "content": { "type": "document", "format": "markdown", "text": "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes.\n" }
}'
```

Una página HTML al portugués, con una referencia suya y prioridad baja:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
  "request": { "reference": "page-100004", "priority": "low" },
  "source_language": "es",
  "target_languages": ["pt"],
  "content": { "type": "document", "format": "html", "text": "<h1>Bienvenida</h1><p>Lee la <b>guía</b> antes de empezar.</p>" }
}'
```

| Campo | Significado |
|---|---|
| `content.format` | `plain`, `markdown` o `html` |
| `content.text` | El documento completo, no vacío. En JSON, los saltos de línea se escriben `\n` y las comillas `\"` |

Sin `request.uuid`, el servicio crea uno y lo devuelve en la respuesta, `201 Created`. Guárdelo.

La respuesta indica en `units` en cuántos fragmentos de texto se ha dividido el documento, y en `characters` cuántos caracteres contienen. El marcado y el código no se cuentan.

## 2. Preparar el documento para una traducción mejor

- **Un párrafo por línea.** En texto plano y en Markdown, cada línea se traduce por separado de las demás. Un párrafo partido en varias líneas llega al modelo a trozos.
- **El código, en bloques de código.** Los bloques de código entre vallas y sangrados, el código en línea y, en HTML, `pre`, `code`, `script` y `style` nunca se traducen. El texto que queda fuera de ellos, sí.
- **Un solo idioma.** Se considera que todos los fragmentos de un documento están en su idioma principal. Un pasaje en otro idioma se traduce como si estuviera en el idioma principal.
- **Los atributos se mantienen.** En HTML, los valores de los atributos, como `alt` y `title`, se conservan tal cual.

## 3. Seguirla

```bash
curl -H "authorization: Bearer svk_ingest.…" https://translation.example.org/v1/translations/<uuid>
```

Cuando el idioma está `done`, su resultado puede leerse. Véase [Seguir y cancelar](page:guides/follow-and-cancel).

## 4. Leer el documento

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/<uuid>/targets/en/result?format=text"
```

Con `format=text`, la respuesta es el propio documento, con el tipo de contenido de su formato:

| Formato | Tipo de contenido |
|---|---|
| `plain` | `text/plain; charset=utf-8` |
| `markdown` | `text/markdown; charset=utf-8` |
| `html` | `text/html; charset=utf-8` |

```text
# Welcome

Read [the guide](https://docs.example.org/guia) first.
```

La marca del encabezado, el destino del enlace y la línea en blanco son los del original. La página HTML vuelve con las mismas etiquetas:

```html
<h1>Boas-vindas</h1><p>Leia o <b>guia</b> antes de começar.</p>
```

Sin `format`, o con `format=json`, la respuesta es un JSON con el documento en `target.content.text` y su huella, el SHA-256 de ese texto. `vtt` y `srt` son solo para segmentos: un documento responde `422 format_unsupported`.

## Cuando falla

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `400 invalid_request` | `format` no es uno de los tres, `text` está vacío o el JSON no es válido | Corregir el cuerpo |
| `422 content_too_large` | Más fragmentos o caracteres que los límites, o un fragmento más largo que `UNIT_MAX_CHARACTERS` (20,000 caracteres) | Dividir el documento; una línea muy larga cuenta como un fragmento |
| `413` | El cuerpo supera `BODY_LIMIT_BYTES` (16 MiB) | Dividir el documento |
| El marcado aparece traducido | El servicio no reconoce ese marcado, por ejemplo una construcción de una extensión de Markdown | Ponerlo dentro de un código en línea o de un bloque de código, o usar HTML |
| Un idioma `failed` con `translation_broken` | El motor no ha podido traducir algunos fragmentos | Revisar el texto del documento |
