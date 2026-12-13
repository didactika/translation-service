---
title: Translate a document
summary: How to translate a document in plain text, Markdown or HTML so that its markup, code and links are kept, and how to read it back in its own format.
order: 40
---

This guide translates a whole document. The service separates the text from the markup, translates only the text and writes the document back with the markup as it was. [Content kinds](page:concepts/content-kinds) lists exactly what is kept in each format.

## What you need

- A credential with the scopes `translations:write` and `translations:read`.
- The document as text, in UTF-8, in one of three formats: `plain`, `markdown` or `html`.

## 1. Ask for the translation

A Markdown document into English:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
  "source_language": "es",
  "target_languages": ["en"],
  "content": { "type": "document", "format": "markdown", "text": "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes.\n" }
}'
```

An HTML page into Portuguese, with a reference of yours and a low priority:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
  "request": { "reference": "page-100004", "priority": "low" },
  "source_language": "es",
  "target_languages": ["pt"],
  "content": { "type": "document", "format": "html", "text": "<h1>Bienvenida</h1><p>Lee la <b>guía</b> antes de empezar.</p>" }
}'
```

| Field | Meaning |
|---|---|
| `content.format` | `plain`, `markdown` or `html` |
| `content.text` | The whole document, not empty. In JSON, line breaks are written `\n` and quotes `\"` |

Without `request.uuid` the service creates one and returns it in the answer, `201 Created`. Keep it.

The answer says in `units` how many pieces of text the document was split into, and in `characters` how many characters they hold. Markup and code are not counted.

## 2. Prepare the document for a better translation

- **One paragraph per line.** In plain text and Markdown each line is translated apart from the others. A paragraph broken over several lines reaches the model in pieces.
- **Code in code blocks.** Fenced and indented code blocks, inline code and, in HTML, `pre`, `code`, `script` and `style` are never translated. Text outside them is.
- **One language.** Every piece of a document is taken to be in its main language. A passage in another language is translated as if it were in the main language.
- **Attributes stay.** In HTML, attribute values such as `alt` and `title` are kept as they are.

## 3. Follow it

```bash
curl -H "authorization: Bearer svk_ingest.…" https://translation.example.org/v1/translations/<uuid>
```

When the language is `done`, its result can be read. See [Follow and cancel](page:guides/follow-and-cancel).

## 4. Read the document

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/<uuid>/targets/en/result?format=text"
```

With `format=text` the answer is the document itself, with the content type of its format:

| Format | Content type |
|---|---|
| `plain` | `text/plain; charset=utf-8` |
| `markdown` | `text/markdown; charset=utf-8` |
| `html` | `text/html; charset=utf-8` |

```text
# Welcome

Read [the guide](https://docs.example.org/guia) first.
```

The heading mark, the link target and the blank line are those of the original. The HTML page comes back with the same tags:

```html
<h1>Boas-vindas</h1><p>Leia o <b>guia</b> antes de começar.</p>
```

Without `format`, or with `format=json`, the answer is JSON with the document in `target.content.text` and its fingerprint, the SHA-256 of that text. `vtt` and `srt` are for segments only: a document answers `422 format_unsupported`.

## When it fails

| Symptom | Cause | What to do |
|---|---|---|
| `400 invalid_request` | `format` is not one of the three, `text` is empty, or the JSON is not valid | Correct the body |
| `422 content_too_large` | More pieces or characters than the limits, or one piece longer than `UNIT_MAX_CHARACTERS` (20,000 characters) | Split the document; a very long line counts as one piece |
| `413` | The body is larger than `BODY_LIMIT_BYTES` (16 MiB) | Split the document |
| Markup appears translated | The markup is not one the service recognises, for example a construction of an extension of Markdown | Put it inside a code span or a code block, or use HTML |
| A language `failed` with `translation_broken` | The engine could not translate some pieces | Check the text of the document |
