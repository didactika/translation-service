---
title: Translate short texts at once
summary: How to translate a few short texts in one call with POST /v1/translate, what the answer looks like, its limits and what to do when it fails.
order: 20
---

`POST /v1/translate` works like an online translator: the texts are translated while the call waits, and nothing is stored. It is meant for a few short texts, such as the labels of an application, a title or a sentence. Anything larger goes through `POST /v1/translations`, which stores the request and its result: see [Translate timed segments](page:guides/translate-timed-segments) and [Translate a document](page:guides/translate-a-document).

## What you need

- A credential with the scope `translations:write`.
- The texts, all in one language, and the language to translate them into.

## Send the texts

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translate -d '{
  "source_language": "es",
  "target_language": "en",
  "texts": ["Guardar", "Cancelar"]
}'
```

| Field | Meaning |
|---|---|
| `source_language` | The language of every text |
| `target_language` | The language to translate into |
| `texts` | The texts, at least one |

The body accepts nothing else: a field that is not in this table is refused with `400 invalid_request`.

## The answer

`200 OK`, with the texts translated in the same order:

```json
{
  "source_language": "es",
  "target_language": "en",
  "texts": ["Save", "Cancel"],
  "route": { "model": "from_romance", "score": null }
}
```

`route` names the model that translated the texts and the score of its route; see [Routes and models](page:concepts/routes-and-models). When `source_language` and `target_language` are the same, the texts come back as they were and the route is `{ "model": "copy", "score": null }`.

Each text is translated on its own, without the context of the others. A text longer than 220 characters is cut into pieces at the end of a sentence, translated and joined again. A translation that comes out broken is translated once more. If it is still broken, that text comes back empty (or as it was, when it is one short word), and the answer does not list it: the immediate answer has no `review`. Ask with `POST /v1/translations` when you need to know which pieces were left; see [Segments and alignment](page:concepts/segments-and-alignment).

## Limits

| Limit | Variable | Default |
|---|---|---|
| Texts in one call | `IMMEDIATE_MAX_TEXTS` | 100 |
| Characters of all the texts together | `IMMEDIATE_MAX_CHARACTERS` | 10,000 |

Above either limit the API answers `422 content_too_large`:

```json
{
  "type": "https://translation.example.org/problems/content-too-large",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "Translate at most 100 texts and 10000 characters at once; ask for larger content with POST /v1/translations.",
  "code": "content_too_large"
}
```

The call uses one slot of the engine, the same slots the blocks of stored translations use. Keep these limits small, so that the API answers fast and does not hold slots for long.

## When it fails

| Answer | Cause | What to do |
|---|---|---|
| `400 invalid_request` | The body does not match: a missing field, an empty list, a language code that is not one, or an extra field | Correct the body; `detail` names the field |
| `422 content_too_large` | Over the limits | Send fewer texts, or use `POST /v1/translations` |
| `422 pair_unsupported` | No route translates the source language into the target language | Check the pairs with `GET /v1/languages` |
| `422 translation_broken` | Every text came out broken, even after a second try | Check the texts; try them one by one |
| `503 engine_busy` | Every slot of the engine is busy | Try again in a few seconds |
| `503 engine_unavailable` | The engine does not answer | Try again later; operators see it in the metrics of the calls to the engine |
| `429 rate_limited` | More than `RATE_LIMIT_PER_MINUTE` calls in a minute | Slow down |

Nothing is stored, so there is nothing to follow or cancel: a call that fails can be repeated as it is.
