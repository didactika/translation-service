---
title: Tipos de contenido
summary: Los tres tipos de contenido que traduce el servicio, qué se conserva del texto plano, Markdown y HTML, cómo se trata un contenido con varios idiomas y qué se copia o se deja tal cual.
order: 20
---

Una solicitud lleva un contenido, de uno de tres tipos: `texts`, `segments` o `document`. El servicio descompone el contenido en *fragmentos*, los tramos de texto que traduce, y después de traducirlos los vuelve a reunir en un contenido del mismo tipo. Esta página explica qué es un fragmento en cada tipo y qué se conserva a su alrededor.

## Textos sueltos

```json
{ "type": "texts", "items": ["Guardar", "Cancelar", { "text": "Upload", "language": "en" }] }
```

Cada elemento es un texto independiente: una etiqueta, un título, una frase. Un elemento se escribe como una cadena o como un objeto con `text` y, cuando no está en el idioma principal, `language`. Cada elemento es un fragmento y se traduce por separado, sin el contexto de los demás.

El resultado tiene los mismos elementos en el mismo orden, cada uno escrito como un objeto con su `text`. Al portugués, por ejemplo:

```json
{ "type": "texts", "items": [{ "text": "Salvar" }, { "text": "Cancelar" }, { "text": "Carregar" }] }
```

Un elemento que se deja en su propio idioma, porque ninguna ruta lo traduce al idioma de destino, conserva también su `language` en el resultado.

## Segmentos con tiempos

```json
{
  "type": "segments",
  "items": [
    { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
    { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
  ]
}
```

Un segmento es un fragmento de texto ligado a un intervalo de tiempo: `start_ms` y `end_ms` en milisegundos, con `end_ms` no anterior a `start_ms`, un `text` y, cuando no está en el idioma principal, `language`. Cada segmento es un fragmento.

El resultado tiene los mismos segmentos, con los mismos tiempos y en el mismo orden. Los segmentos no se traducen uno a uno: el motor une los segmentos consecutivos en frases, traduce las frases y reparte cada frase traducida entre sus segmentos. [Segmentos y alineación](page:concepts/segments-and-alignment) explica cómo.

## Documentos

```json
{ "type": "document", "format": "markdown", "text": "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes.\n" }
```

Un documento es un único texto en uno de tres formatos. El servicio separa el texto que hay que traducir de todo lo demás, traduce el texto y vuelve a escribir el documento con todo lo demás exactamente como estaba:

```text
# Welcome

Read [the guide](https://docs.example.org/guia) first.
```

Lo que cuenta como texto que hay que traducir depende del formato.

### Texto plano (`plain`)

| Se conserva tal cual | Se traduce |
|---|---|
| Los saltos de línea, las líneas en blanco y los espacios al principio y al final de cada línea | Cada línea, como un fragmento |

### Markdown (`markdown`)

| Se conserva tal cual | Se traduce |
|---|---|
| Los saltos de línea y las líneas en blanco | El texto de cada línea, como un fragmento, o el de cada celda de una tabla |
| El marcado al principio de una línea: encabezados (`#`), citas (`>`), marcadores de lista (`-`, `*`, `+`, `1.`, `1)`) y casillas de tarea (`[ ]`, `[x]`) | |
| Los bloques de código entre vallas (```` ``` ```` o `~~~`) y los bloques de código sangrados, completos | |
| Las líneas horizontales, las definiciones de referencias de enlace (`[name]: address`) y la línea separadora de una tabla | |
| Las barras de las filas de las tablas | |
| El código en línea (`` `code` ``), los destinos de enlaces e imágenes (`](address)`, `][name]`), los corchetes de enlaces e imágenes y las etiquetas HTML en línea | El texto de los enlaces y de las descripciones de las imágenes |
| El `#` de cierre de un encabezado | |

Las marcas de énfasis (`*`, `_`) no se separan: viajan dentro del texto que se entrega al modelo.

### HTML (`html`)

| Se conserva tal cual | Se traduce |
|---|---|
| Todas las etiquetas, con sus atributos, los comentarios, `<!DOCTYPE>` y las secciones CDATA | Cada nodo de texto entre etiquetas, como un fragmento |
| Todo el contenido de `script`, `style`, `pre`, `code`, `textarea`, `svg` y `math` | |
| Los espacios al principio y al final de un nodo de texto | |

Las entidades como `&amp;` o `&#233;` se decodifican antes de que el texto llegue al modelo, y `&`, `<` y `>` se vuelven a escapar en la traducción. Los valores de los atributos, como `alt` o `title`, forman parte de su etiqueta y no se traducen.

### En todos los formatos

- Un tramo de texto sin ninguna letra, como un número o un signo de puntuación, se conserva y no se traduce.
- Dentro de un fragmento, las secuencias de espacios y saltos de línea se convierten en un solo espacio.
- En texto plano y en Markdown, las líneas se traducen por separado: una frase escrita en dos líneas se traduce como dos fragmentos. Dentro de una línea de Markdown, el código en línea y los destinos de los enlaces también cortan el texto en fragmentos separados. Escriba cada párrafo en una sola línea para dar al modelo frases completas.
- Un documento está entero en su idioma principal. A diferencia de los textos y los segmentos, no puede marcar un pasaje en otro idioma.

Un documento vuelve en el mismo formato. Su resultado puede leerse como JSON o como texto, con el tipo de contenido de su formato: `text/plain`, `text/markdown` o `text/html`.

## Varios idiomas en un contenido

Cada elemento de `texts` y de `segments` puede indicar su propio idioma con `language`; los demás están en el idioma principal, `source_language`. Para cada idioma de destino, cada fragmento se trata según su propio idioma:

| El fragmento está | Qué se hace | Se cuenta en |
|---|---|---|
| Ya en el idioma de destino | Se copia tal cual | `copied` |
| En un idioma con una ruta al idioma de destino | Se traduce desde su propio idioma, con esa ruta | |
| En un idioma secundario sin ruta al idioma de destino | Se deja tal cual; en el resultado conserva su `language` | `untranslated` |

Por ejemplo, un contenido en español con un segmento en inglés, traducido al inglés y al francés: al inglés, el segmento en inglés se copia; al francés, se traduce desde el inglés y el resto desde el español.

Un idioma de destino falla de inmediato con `pair_unsupported` cuando ninguna ruta traduce el idioma principal a ese idioma y algún fragmento está en el idioma principal. Los demás idiomas de destino continúan.

Los códigos de idioma se escriben como los escribe el catálogo del motor: dos o tres letras minúsculas, ISO 639-1 cuando existe, seguidas de forma opcional por una región (`pt-br`). El servicio los pasa a minúsculas y elimina los espacios sobrantes. Un idioma de destino repetido en `target_languages` se cuenta una sola vez.

## Límites

| Límite | Variable | Valor predeterminado | Si se supera |
|---|---|---|---|
| Idiomas de destino en una solicitud | `MAX_TARGETS` | 20 | `422 content_too_large` |
| Fragmentos en una solicitud | `MAX_UNITS` | 50,000 | `422 content_too_large` |
| Caracteres de todos los fragmentos | `MAX_CHARACTERS` | 5,000,000 | `422 content_too_large` |
| Caracteres de un fragmento | `UNIT_MAX_CHARACTERS` | 20,000 | `422 content_too_large` |
| Textos en `POST /v1/translate` | `IMMEDIATE_MAX_TEXTS` | 100 | `422 content_too_large` |
| Caracteres en `POST /v1/translate` | `IMMEDIATE_MAX_CHARACTERS` | 10,000 | `422 content_too_large` |
| Tamaño del cuerpo de una solicitud | `BODY_LIMIT_BYTES` | 16 MiB | `413` |

En un documento, los fragmentos y los caracteres se cuentan después de descomponerlo, así que el marcado y el código no cuentan. La respuesta a una solicitud da ambas cifras, como `units` y `characters`.
