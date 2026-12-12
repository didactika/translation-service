# User manual

How to use the translation service, step by step. Every example uses invented texts and
identifiers. The full contract, with every field and answer, is in
[`docs/api/openapi.yaml`](../api/openapi.yaml) and [`docs/api/asyncapi.yaml`](../api/asyncapi.yaml).

All the calls carry a credential:

```bash
export TL=https://translation.example.org
export AUTH="authorization: Bearer svk_ingest.…"
```

## 1. Translate short texts at once

For a few short texts (buttons, titles, a sentence), the answer comes back in the same call
and nothing is stored:

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translate -d '{
  "source_language": "es", "target_language": "en", "texts": ["Guardar", "Cancelar"]
}'
```

```json
{ "source_language": "es", "target_language": "en", "texts": ["Save", "Cancel"], "route": { "model": "opus-mt-es-en", "score": 0.93 } }
```

At most `IMMEDIATE_MAX_TEXTS` texts and `IMMEDIATE_MAX_CHARACTERS` characters; more answers
`422 content_too_large`. A busy engine answers `503 engine_busy`: try again in a few seconds.

## 2. Ask for a translation

For anything larger, ask for a translation and read it when it is done. The content is one
of three kinds:

```bash
# Timed segments: their times are kept.
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translations -d '{
  "request": { "reference": "course-2026/unit-01" },
  "source_language": "es", "target_languages": ["en", "fr"],
  "content": { "type": "segments", "items": [
    { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
    { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
  ] }
}'

# A document: plain, markdown or html; its format is kept.
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translations -d '{
  "source_language": "es", "target_languages": ["pt"],
  "content": { "type": "document", "format": "markdown", "text": "# Bienvenida\n\nLee [la guía](https://docs.example.org/guia) antes." }
}'

# Loose texts, each in the main language or in its own.
curl -H "$AUTH" -H "content-type: application/json" -X POST $TL/v1/translations -d '{
  "source_language": "es", "target_languages": ["it"],
  "content": { "type": "texts", "items": ["Guardar", { "text": "Upload", "language": "en" }] }
}'
```

- `source_language` is the main language; a piece in another language says so with `language`.
- `request.uuid` is yours, or the service creates one; asking again with the same `uuid`
  creates no new work. `request.reference` is any text of yours, given back in every event.
- Each piece is translated from its own language. What is already in the target language is
  copied; a piece in a language without route into the target is left as it is (it keeps
  `language` in the result and is counted in `untranslated`).
- In Markdown, the markup at the start of lines, the bars of tables, code, link targets and
  HTML are kept; in HTML, tags, entities, scripts, styles and code are kept.

## 3. Follow it

```bash
curl -H "$AUTH" $TL/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
curl -H "$AUTH" "$TL/v1/translations?status=completed&reference=course-2026/unit-01"
```

The request goes through `queued`, `planning`, `translating` and ends `completed` (at least
one language done), `failed` or `canceled`. Each entry of `targets` says the state of one
language, its blocks done, what was copied or left untranslated, the routes used and its
failure, if any.

## 4. Read the results

```bash
curl -H "$AUTH" "$TL/v1/translations/<uuid>/targets/en/result"               # JSON
curl -H "$AUTH" "$TL/v1/translations/<uuid>/targets/en/result?format=vtt"    # segments as WebVTT
curl -H "$AUTH" "$TL/v1/translations/<uuid>/targets/en/result?format=srt"    # segments as SubRip
curl -H "$AUTH" "$TL/v1/translations/<uuid>/targets/pt/result?format=text"   # a document in its format
```

A language not done yet answers `409 result_not_ready`; a result past
`RESULT_RETENTION_HOURS` answers `410 result_expired`.

## 5. Cancel

```bash
curl -H "$AUTH" -X DELETE $TL/v1/translations/<uuid>
```

Blocks not started are skipped, the content and every result are erased.

## 6. When something fails

| Code | What happened | What to do |
|---|---|---|
| `content_too_large` | Over the limits of the service | Split the content |
| `pair_unsupported` | No route from the main language into that target | Nothing; the other languages go on |
| `translation_broken` | The engine could not produce a usable translation of the text | Check the text |
| `engine_unavailable`, `retries_exhausted` | The engine failed several times | Ask again later; operators get `notification_generated` |

## 7. By orders on the message bus

Publish `translation.translate_content` (routing key and AMQP `type`) on `EVENT_EXCHANGE`
with the same body plus `uuid` and `fired_at`, and bind a queue of yours to
`translation.translation_completed`, `translation.translation_failed` and
`translation.translation_request_completed`. Each `translation_completed` carries the whole
content of one language; a large one comes in several events with `target.part =
{index, count}`: join them by `index` and check the result against `target.sha256` (for
items, SHA-256 of their JSON with the keys in the order `start_ms`, `end_ms`, `text`,
`language` and no spaces; for a document, of its text). To cancel, publish
`translation.cancel_translation` with `request.uuid`.

## 8. Operate it

| Question | Where |
|---|---|
| Is it up? | `GET /health/live`, `GET /health/ready` |
| What is waiting? | `GET /v1/operations/queue` |
| How is it going? | `GET /v1/operations/metrics` (or `Accept: text/plain` for Prometheus) |
| How much can the engine take? | `GET /v1/operations/engine` |
| Which pairs and how good? | `GET /v1/routes`, `GET /v1/languages` |

Scale by adding workers and engine slots: blocks are independent; when the engine is full
it answers `429` and the block waits without spending an attempt. A worker that dies leaves
its jobs reserved; another takes them once the reservation expires (five minutes).
