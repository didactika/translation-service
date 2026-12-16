---
title: Read the result
summary: How to read the result of each target language in every format, what each field of the JSON result means, how long results are kept and how to check that a result arrived complete.
order: 50
---

Each target language of a request has its own result, which exists once that language is `done`. This guide reads it in each format and checks it.

## The call

```text
GET /v1/translations/{uuid}/targets/{language}/result?format=json|vtt|srt|text
```

It needs the scope `translations:read`, and the request must be yours unless you have `translations:read_all`.

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/targets/en/result"
```

## Formats

| Kind of content | `json` | `vtt` | `srt` | `text` |
|---|---|---|---|---|
| `segments` | Yes | WebVTT | SubRip | One segment per line, without times |
| `texts` | Yes | No | No | One text per line |
| `document` | Yes | No | No | The document, with the content type of its format |

`json` is the default. A format that does not fit the kind of content answers `422 format_unsupported`.

## The JSON result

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

| Field | Meaning |
|---|---|
| `request.uuid`, `request.reference` | The request and your reference, if it had one |
| `target.language` | The target language |
| `target.routes` | The routes used: one per source language that was translated, with the model and its score |
| `target.copied` | Pieces already in the target language, copied as they were |
| `target.untranslated` | Pieces in a language without a route into the target language, left as they were |
| `target.review` | Pieces left without translation for review, `[{index, reason: "broken"}]`: empty, or the original when it is one short word. Check them before you publish the result |
| `target.item_count` | Items of the content; 1 for a document |
| `target.sha256` | The fingerprint of the content; see below |
| `target.bytes` | The size, in bytes, of what the fingerprint covers |
| `target.content` | The translated content, of the same kind as the one asked for. An item left in another language carries `language` |
| `metrics.compute_ms` | The time the engine spent on the blocks of this language, in milliseconds |
| `expires_at` | When the result will be deleted |

## How long a result is kept

A result is kept `RESULT_RETENTION_HOURS` after its language was done: 168 hours, seven days, by default. Then it is deleted. The request itself, without its content or results, is kept `RETENTION_REQUEST_DAYS` after it ended (30 days by default).

| Answer | Meaning |
|---|---|
| `200` | The result |
| `404 not_found` | The request does not exist, is not yours, or has no such target language |
| `409 result_not_ready` | The language is not `done` yet: it is pending, translating, assembling, failed or canceled. `detail` says its status |
| `410 result_expired` | The language was done, but its result passed its retention and was deleted |
| `410 result_canceled` | The translation was canceled before it ended; its results were deleted |
| `410 result_failed` | The language failed; read its `failure` |
| `422 format_unsupported` | The format does not fit the kind of content |

Copy the results you want to keep before `expires_at`. With the message bus the whole content arrives in the event `translation_completed`, and you do not need to read it from the API; see [Events and orders](page:guides/events-and-orders).

## Check the fingerprint

`sha256` lets you check that what you received is the whole content, unchanged. It is computed this way:

| Kind of content | The SHA-256, in hexadecimal, of |
|---|---|
| `texts`, `segments` | The JSON of the list of items, in UTF-8, with no spaces, and the keys of each item in the order `start_ms`, `end_ms`, `text`, `language`, only those present |
| `document` | The text of the document, in UTF-8 |

For the example above, the canonical JSON of the items is:

```json
[{"start_ms":1200,"end_ms":4380,"text":"Welcome to the first session of the course."},{"start_ms":8400,"end_ms":11900,"text":"Let us start with the reading list."}]
```

It is 164 bytes long, the value of `bytes`, and its SHA-256 is the value of `sha256`. In Node.js:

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

The same check applies to the parts of a content that arrives in several events, once they are joined.
