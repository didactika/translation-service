---
title: First request
summary: From nothing to a translated result, with curl, a service key, a short text translated at once and timed segments translated into two languages.
order: 30
---

This page goes from an installed service to a translated result. It uses curl and assumes the service of [Installation](page:getting-started/installation) runs at `http://localhost:3000`. On another deployment, replace the address, for example with `https://translation.example.org`.

## 1. Have a key

Every call except the health routes needs a credential in the `Authorization` header. Create a service key with the scopes `translations:read`, `translations:write` and `operations:read`, as in [Installation](page:getting-started/installation), and keep it in two shell variables:

```bash
export TL=http://localhost:3000
export AUTH="authorization: Bearer svk_admin.…"
```

Check that the key works and that the engine answers:

```bash
curl -H "$AUTH" $TL/v1/operations/engine
```

A `200` with the slots and the models of the engine means you can go on. A `401` means the key is wrong; a `403`, that it lacks `operations:read`.

## 2. Translate two words at once

For a few short texts, `POST /v1/translate` answers in the same call and stores nothing:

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

The texts come back in the same order. `route` names the model that translated them. With the default model, Spanish to English is served by the model the engine calls `from_romance`, and its route has no score (`null`). [Routes and models](page:concepts/routes-and-models) explains both.

## 3. Ask for a translation

Anything larger goes through `POST /v1/translations`: the service stores the request, works on it in the background and keeps the result. This request asks for two timed segments in English and French. The second segment is already in English, which it says with `language`:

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

| Field | Meaning |
|---|---|
| `request.uuid` | Your identifier of the request. Leave it out and the service creates one. Asking again with the same `uuid` creates no new work |
| `request.reference` | A free text of yours, up to 200 characters, given back unchanged. No secrets or personal data |
| `request.priority` | `high`, `normal` (the default) or `low`: the order in which the queue takes the work |
| `source_language` | The main language: that of every piece that does not say its own |
| `target_languages` | The languages to translate into, 20 at most by default |
| `content` | The content: here, timed segments |

The answer is `201 Created`, with the request in the status `queued` and one entry per target language:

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

`units` is the number of pieces to translate, and `characters` the characters they hold.

## 4. Follow it

```bash
curl -H "$AUTH" $TL/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

The request goes through `queued`, `planning` and `translating`, and ends `completed`, `partially_completed`, `failed` or `canceled`. Each target language goes through `pending`, `translating` and `assembling`, and ends `done`, `failed` or `canceled`. Ask again every few seconds until the request ends. Once it is completed:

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

Each language was worked on its own:

- Into English, the first segment was translated from Spanish and the second, already in English, was copied (`copied: 1`): one block.
- Into French, both segments were translated, each from its own language: the first from Spanish and the second from English. Pieces of different languages go in different blocks, so there were two, and two routes.

## 5. Read the result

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

The segments keep their times. Without `format`, or with `format=json`, the answer is the whole result with its fingerprint:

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

The result is kept until `expires_at`, seven days after the language was done by default. After that the same call answers `410 result_expired`.

## What can go wrong

| Answer | Cause | What to do |
|---|---|---|
| `400 invalid_request` | The body does not match the contract; `detail` names the field. Fields that are not in the contract are refused too | Correct the body |
| `422 content_too_large` | Too many pieces, characters or target languages, or too much for `POST /v1/translate` | Split the content, or use `POST /v1/translations` |
| `409 result_not_ready` | The language is not done yet | Wait and ask again |
| A target language `failed` with `pair_unsupported` | No route translates the main language into it | Nothing: the other languages go on. See [Choose a model](page:guides/choose-a-model) |
| `503 engine_busy` on `POST /v1/translate` | Every slot of the engine is busy | Try again in a few seconds |

## Next steps

- [Translate timed segments](page:guides/translate-timed-segments) and [Translate a document](page:guides/translate-a-document) for each kind of content.
- [Read the result](page:guides/read-the-result) for every format and the fingerprint.
- [Events and orders](page:guides/events-and-orders) to receive the result on the message bus instead of asking for it.
