---
title: Content kinds
summary: The three kinds of content the service translates, what is kept of plain text, Markdown and HTML, how a content with several languages is handled, and what is copied or left as it is.
order: 20
---

A request carries one content, of one of three kinds: `texts`, `segments` or `document`. The service takes the content apart into *pieces*, the stretches of text it translates, and after translating them puts them back into a content of the same kind. This page explains what a piece is for each kind and what is kept around it.

## Loose texts

```json
{ "type": "texts", "items": ["Guardar", "Cancelar", { "text": "Upload", "language": "en" }] }
```

Each item is a text on its own: a label, a title, a sentence. An item is written as a string, or as an object with `text` and, when it is not in the main language, `language`. Each item is one piece, translated on its own, without the context of the others.

The result has the same items in the same order, each written as an object with its `text`. Into Portuguese, for example:

```json
{ "type": "texts", "items": [{ "text": "Salvar" }, { "text": "Cancelar" }, { "text": "Carregar" }] }
```

An item left in its own language, because no route translates it into the target language, also keeps its `language` in the result.

## Timed segments

```json
{
  "type": "segments",
  "items": [
    { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
    { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
  ]
}
```

A segment is a piece of text tied to a span of time: `start_ms` and `end_ms` in milliseconds, with `end_ms` not before `start_ms`, a `text` and, when it is not in the main language, `language`. Each segment is one piece.

The result has the same segments, with the same times, in the same order. Segments are not translated one by one: the engine joins consecutive segments into sentences, translates the sentences and shares each translated sentence back among its segments. [Segments and alignment](page:concepts/segments-and-alignment) explains how.

## Documents

```json
{ "type": "document", "format": "markdown", "text": "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes.\n" }
```

A document is one text in one of three formats. The service separates the text to translate from everything else, translates the text, and writes the document back with everything else exactly as it was:

```text
# Welcome

Read [the guide](https://docs.example.org/guia) first.
```

What counts as text to translate depends on the format.

### Plain text (`plain`)

| Kept as it is | Translated |
|---|---|
| Line breaks, blank lines and the spaces at the start and end of each line | Each line, as one piece |

### Markdown (`markdown`)

| Kept as it is | Translated |
|---|---|
| Line breaks and blank lines | The text of each line, as one piece, or of each cell of a table |
| The markup at the start of a line: headings (`#`), quotes (`>`), list markers (`-`, `*`, `+`, `1.`, `1)`) and task boxes (`[ ]`, `[x]`) | |
| Code blocks between fences (```` ``` ```` or `~~~`) and indented code blocks, whole | |
| Horizontal rules, link reference definitions (`[name]: address`) and the separator line of a table | |
| The bars of table rows | |
| Inline code (`` `code` ``), link and image targets (`](address)`, `][name]`), the brackets of links and images, and inline HTML tags | The text of links and of image descriptions |
| The closing `#` of a heading | |

Emphasis marks (`*`, `_`) are not taken apart: they travel inside the text given to the model.

### HTML (`html`)

| Kept as it is | Translated |
|---|---|
| Every tag, with its attributes, comments, `<!DOCTYPE>` and CDATA sections | Every text node between tags, as one piece |
| The whole content of `script`, `style`, `pre`, `code`, `textarea`, `svg` and `math` | |
| The spaces at the start and end of a text node | |

Entities such as `&amp;` or `&#233;` are decoded before the text goes to the model, and `&`, `<` and `>` are escaped again in the translation. Attribute values, such as `alt` or `title`, are part of their tag and are not translated.

### In every format

- A stretch of text without any letter, such as a number or punctuation, is kept, not translated.
- Inside a piece, runs of spaces and line breaks become one space.
- In plain text and Markdown the lines are translated apart from each other: a sentence written over two lines is translated as two pieces. Inside a Markdown line, inline code and link targets also cut the text into separate pieces. Write each paragraph on one line to give the model whole sentences.
- A document is entirely in its main language. Unlike texts and segments, it cannot mark a passage in another language.

A document comes back in the same format. Its result can be read as JSON or as text, with the content type of its format: `text/plain`, `text/markdown` or `text/html`.

## Several languages in one content

Each item of `texts` and `segments` may say its own language with `language`; the others are in the main language, `source_language`. For every target language, each piece is handled by its own language:

| The piece is | It is | Counted in |
|---|---|---|
| Already in the target language | Copied as it is | `copied` |
| In a language with a route into the target language | Translated from its own language, with that route | |
| In a secondary language without a route into the target language | Left as it is; in the result it keeps its `language` | `untranslated` |

For example, a Spanish content with one English segment, translated into English and French: into English the English segment is copied; into French it is translated from English and the rest from Spanish.

A target language fails at once with `pair_unsupported` when no route translates the main language into it and some piece is in the main language. The other target languages go on.

Language codes are written as the catalogue of the engine writes them: two or three lower-case letters, ISO 639-1 where it exists, optionally followed by a region (`pt-br`). The service turns them to lower case and trims spaces. A target language repeated in `target_languages` is counted once.

## Limits

| Limit | Variable | Default | Above it |
|---|---|---|---|
| Target languages in one request | `MAX_TARGETS` | 20 | `422 content_too_large` |
| Pieces in one request | `MAX_UNITS` | 50,000 | `422 content_too_large` |
| Characters of all the pieces | `MAX_CHARACTERS` | 5,000,000 | `422 content_too_large` |
| Characters of one piece | `UNIT_MAX_CHARACTERS` | 20,000 | `422 content_too_large` |
| Texts in `POST /v1/translate` | `IMMEDIATE_MAX_TEXTS` | 100 | `422 content_too_large` |
| Characters in `POST /v1/translate` | `IMMEDIATE_MAX_CHARACTERS` | 10,000 | `422 content_too_large` |
| Size of the body of a request | `BODY_LIMIT_BYTES` | 16 MiB | `413` |

For a document, the pieces and characters are counted after the document is taken apart, so markup and code do not count. The answer to a request gives both figures, as `units` and `characters`.
