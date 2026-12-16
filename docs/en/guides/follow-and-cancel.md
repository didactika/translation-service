---
title: Follow and cancel
summary: How to follow a translation and each of its languages, list your translations by status or reference, page through them, and cancel a translation or erase what is left of it.
order: 60
---

A stored translation can be read at any moment while it works and after it ends, until its retention. This guide reads one translation, lists many, and cancels.

## Read one translation

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

It needs `translations:read`. The answer describes the request and each target language:

| Field | Meaning |
|---|---|
| `uuid` | The `request.uuid` |
| `reference` | Your reference, or `null` |
| `priority` | `high`, `normal` or `low` |
| `source` | `api` or `order`: how the request arrived |
| `status` | `queued`, `planning`, `translating`, `completed` (every language done), `partially_completed` (some done, some failed), `failed` (none done) or `canceled` |
| `waiting_for` | What an open translation waits for besides its own work: `none`, `engine_capacity` (the engine is full or loading a model) or `engine_unavailable` (the engine does not answer) |
| `source_language` | The main language |
| `kind` | `texts`, `segments` or `document` |
| `units` | Pieces of text to translate in the content |
| `characters` | Characters of those pieces |
| `targets` | One entry per target language, in alphabetical order |
| `failure` | Why the whole request failed, or `null`; always set when `status` is `failed` |
| `history` | Every status the request went through, with the moment, by the clock of the database, and a `reason` when there is one |
| `created_at` | When it was stored |
| `started_at` | When its first block started, or `null` |
| `finished_at` | When it ended, or `null` |

Each entry of `targets`:

| Field | Meaning |
|---|---|
| `language` | The target language |
| `status` | `pending`, `translating`, `assembling`, `done`, `failed` or `canceled` |
| `blocks.total`, `blocks.done` | Blocks of this language and how many are translated |
| `copied`, `untranslated` | Pieces copied because they are already in this language, and pieces left in a language without a route into it |
| `review` | Pieces left without translation because every translation of them came out broken: `[{index, reason}]`, `index` being their position in the content sent and `reason` `broken`. Empty when every piece was translated |
| `routes` | The routes used, one per source language translated |
| `failure` | Why this language failed, or `null` |
| `finished_at` | When this language ended, or `null` |

A `failure` has four fields:

```json
{ "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
```

`reason_code` is one of the codes of [Errors](page:reference/errors); `retryable` says whether asking again, with a new `request.uuid`, can work; `attempts` is how many times the job was tried.

### How often to ask

Every few seconds is enough. Most of the time goes into the blocks, and `blocks.done` of `blocks.total` says how far each language is. A language is ready to read when it is `done`, even if others are still working. To avoid asking at all, listen to the events of the message bus; see [Events and orders](page:guides/events-and-orders).

## List translations

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations?status=completed&reference=course-2026/unit-01&limit=50"
```

| Parameter | Meaning |
|---|---|
| `status` | Only the translations in this status |
| `reference` | Only the translations with this `request.reference`, exactly |
| `page` | The page, from 1; 1 by default |
| `limit` | The size of the page, from 1 to 200; 50 by default |
| `cursor` | The `pagination.nextCursor` of the previous page, to read by cursor instead of by page |

The newest come first. The answer is HAL, as @didactika/prisma-autoread writes it: `data`, each one a translation as above; `pagination` (`page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrev`); and `_links`. Follow `_links.next` until it is gone, or ask for any page with `page`; the links keep the filters.

To read a list that keeps growing without skipping or repeating translations, read it by cursor: send `cursor` instead of `page` (empty on the first call), and the answer carries `pagination.nextCursor` and a `next` link until the last page. A list read by cursor is read by key and not counted: `pagination` has no `total` nor `totalPages`, and every page costs the same however long the list is. `page` with `cursor` answers `400`.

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

You see only your own translations, unless your credential has `translations:read_all`.

## Cancel

```bash
curl -H "authorization: Bearer svk_ingest.…" -X DELETE \
  https://translation.example.org/v1/translations/ec786b8e-9100-44af-aea7-63057c93d17b
```

It needs `translations:write`. The answer is `202 Accepted` with the translation in the status `canceled`:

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

What a cancellation does:

- the languages still open move to `canceled`, and its plan and the blocks still queued are withdrawn and never run;
- the content, the texts of the blocks and every result of the request are deleted at once, also those of languages that were already done;
- the event `translation_canceled` is published.

Only a translation still `queued`, `planning` or `translating` is canceled. One that has already ended (`completed`, `partially_completed`, `failed` or `canceled`) changes nothing and keeps its results until their retention: the answer is `202` with the translation as it is. Reading a result of a canceled translation answers `410 result_canceled`.

The order `cancel_translation` does the same through the message bus; see [Events and orders](page:guides/events-and-orders).

## When it fails

| Answer | Cause |
|---|---|
| `400 invalid_request` | The `uuid` in the path is not a uuid, or a parameter of the list is wrong |
| `404 not_found` | The translation does not exist or belongs to another requester |
| `403 insufficient_scope` | Reading needs `translations:read`; canceling needs `translations:write` |
