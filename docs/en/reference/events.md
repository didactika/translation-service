---
title: Events
summary: Every order the service takes and every event it publishes on the message bus, with its routing key, when it is sent, its fields and an example.
order: 30
---

The service takes two orders and publishes six events on the topic exchange `EVENT_EXCHANGE` (`events` by default). The [AsyncAPI document](asset:api/asyncapi.yaml) is the contract. [Events and orders](page:guides/events-and-orders) explains how to use them.

## Common rules

| Topic | Rule |
|---|---|
| Routing key | `<EVENT_NAMESPACE>.<name>`, `translation.<name>` by default. The AMQP property `type` holds the same value |
| Envelope | Every message starts with `uuid`, the identifier of the message, and `fired_at`, when it happened, by the clock of the database (the instant of the transaction that made the change), in ISO 8601 UTC with milliseconds; it is the key to order the events by |
| Names | Fields in snake_case; every identifier that is a uuid is called `uuid` |
| The request | Orders carry `request` with `uuid`, `reference` and `priority`. Events carry `request` with `uuid` and, when there was one, `reference`, and nothing else of the request |
| Size | No message is larger than `EVENT_MAX_BYTES` (1 MiB by default) as JSON in UTF-8 |
| Order | No order between messages is agreed |
| Delivery | Events are written to an outbox in the same transaction as their change and sent afterwards: an event exists if and only if its change was saved |
| Properties | Events are sent as persistent messages, `content_type` `application/json`, `message_id` equal to `uuid`, and a header `type` |
| Signature | Optional, in the headers `x-signature-key` and `x-signature` |

| Message | Kind | Routing key |
|---|---|---|
| `translate_content` | Order | `translation.translate_content` |
| `cancel_translation` | Order | `translation.cancel_translation` |
| `translation_started` | Event | `translation.translation_started` |
| `translation_completed` | Event | `translation.translation_completed` |
| `translation_failed` | Event | `translation.translation_failed` |
| `translation_request_completed` | Event | `translation.translation_request_completed` |
| `translation_canceled` | Event | `translation.translation_canceled` |
| `notification_generated` | Event | `translation.notification_generated` |

## Optional headers

Every message, order or event, may carry two AMQP headers with its signature. They are present only when the sender signs its messages: this service does when `EVENT_SIGNING_KEY_FILE` is set.

| Header | Type | Meaning |
|---|---|---|
| `x-signature-key` | 32 hexadecimal characters | Fingerprint of the signing key: the first 16 bytes of the SHA-256 of its raw public key |
| `x-signature` | Text in base64url | Ed25519 signature over the canonical JSON (keys sorted, no spaces) of `{"message_id", "payload", "type"}`: the AMQP `message_id`, the whole body and the AMQP `type` |

```json
{
  "x-signature-key": "a8d36fd8040a341c152ad0cc1e4657c0",
  "x-signature": "Wm9tZS1leGFtcGxlLXNpZ25hdHVyZS1vZi02NC1ieXRlcy1pbi1iYXNlNjR1cmwtZm9ybWF0LWZvci1kb2NzLW9ubHk"
}
```

The service checks the headers of the orders it takes as `EVENT_SIGNATURE_CHECK` says; whoever consumes its events checks them with its public key. No field of these messages is sealed. [Security](page:concepts/security) explains the signatures and the sealed fields other services use.

## Orders

The subscriber reads both orders from `ORDER_QUEUE` (`translation.orders`), bound with one exact routing key per order. Whoever sends an order sets the AMQP property `type` to its routing key.

### `translate_content`

Asks for texts, segments or a document to be translated. Its body is that of `POST /v1/translations` plus the envelope.

| Field | Required | Meaning |
|---|---|---|
| `uuid`, `fired_at` | Yes | The envelope |
| `request.uuid` | Yes | Your uuid for the request. A repeated one creates no new work |
| `request.reference` | No | Free text of yours, at most 200 characters |
| `request.priority` | No | `high`, `normal` (default) or `low` |
| `source_language` | Yes | The main language |
| `target_languages` | Yes | At least one |
| `content` | Yes | `texts`, `segments` or `document`; see [Content kinds](page:concepts/content-kinds) |

What happens: the request is stored and its plan queued. Content over the limits fails the request at once with `translation_failed`. An order that does not follow its schema is acknowledged and logged, never retried. A field the schema does not have, at any level, is ignored, so that a sender may add fields before this service reads them. So is an order whose signature does not pass the checks of `EVENT_SIGNATURE_CHECK`, and no event answers it.

```json
{
  "uuid": "29a09220-05f3-44a7-97a3-742f71698fd9",
  "fired_at": "2026-12-11T10:00:01.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "page-100004", "priority": "low" },
  "source_language": "es",
  "target_languages": ["pt"],
  "content": { "type": "document", "format": "html", "text": "<h1>Bienvenida</h1><p>Lee la <b>guía</b> antes de empezar.</p>" }
}
```

### `cancel_translation`

Cancels a translation and erases what is left of it.

| Field | Required | Meaning |
|---|---|---|
| `uuid`, `fired_at` | Yes | The envelope |
| `request.uuid` | Yes | The request to cancel |

A cancellation that arrives before its request leaves a canceled request, and the request creates no work when it arrives.

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

## Events

### `translation_started`

Sent once per request, when a worker starts its first block. A request with nothing to translate, because every piece was copied or left, has no block and sends no `translation_started`.

| Field | Meaning |
|---|---|
| `translation.source_language` | The main language |
| `translation.target_languages` | Every target language, in alphabetical order |
| `translation.kind` | `texts`, `segments` or `document` |
| `translation.units` | Pieces of text to translate |

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:01.400Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "translation": { "source_language": "es", "target_languages": ["en", "fr"], "kind": "segments", "units": 2 }
}
```

### `translation_completed`

Sent for each target language once it is done, with its whole translated content, in one event or in several ordered parts.

| Field | Meaning |
|---|---|
| `target.language` | The target language |
| `target.routes` | The routes used: `source`, `model` and `score` |
| `target.copied` | Pieces already in the target language |
| `target.untranslated` | Pieces in a language without a route, left as they were |
| `target.review` | Pieces left without translation, for review: `[{index, reason}]`, `reason` `broken`; empty when every piece was translated |
| `target.item_count` | Items of the whole content; 1 for a document |
| `target.sha256` | Fingerprint of the whole content; see [Read the result](page:guides/read-the-result) |
| `target.bytes` | Size of what the fingerprint covers |
| `target.part` | `index`, from 0, and `count`. A content that fits in one event has `{ "index": 0, "count": 1 }` |
| `target.content` | This part of the content: a run of items, or of whole lines of a document |
| `metrics.duration_ms` | Time from the first block of the request to this language done |

```json
{
  "uuid": "f56d97bc-0591-4537-9900-492e0a90eb85",
  "fired_at": "2026-12-11T09:00:04.210Z",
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
    "part": { "index": 0, "count": 1 },
    "content": {
      "type": "segments",
      "items": [
        { "start_ms": 1200, "end_ms": 4380, "text": "Welcome to the first session of the course." },
        { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list." }
      ]
    }
  },
  "metrics": { "duration_ms": 2810 }
}
```

### `translation_failed`

Sent when one target language fails, with `target_language`, or when the whole request fails, without it. Without `target_language` it is the last event of the request.

| Field | Meaning |
|---|---|
| `target_language` | The language that failed; absent when the whole request failed |
| `failure.reason_code` | `pair_unsupported`, `translation_broken`, `content_too_large`, `content_invalid`, `model_not_resident`, `engine_unavailable`, `retries_exhausted`, or the code of the engine when it refused a call it says cannot work again; see [Errors](page:reference/errors) |
| `failure.message` | What happened, in words |
| `failure.retryable` | Whether asking again, with a new `request.uuid`, can work |
| `failure.attempts` | How many times the job was tried |

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "content_too_large", "message": "The content has 60000 pieces to translate; at most 50000.", "retryable": false, "attempts": 0 }
}
```

### `translation_request_completed`

Sent once, when every target language of a request has ended.

| Field | Meaning |
|---|---|
| `status` | `completed` when every language is done, `partially_completed` when some are done and some failed, `failed` when none is done |
| `partial` | `true` exactly when `status` is `partially_completed` |
| `failure` | With `failed` only: why no language could be translated, the code the languages share or `targets_failed` |
| `targets` | Each language with `status`, `done` or `failed`, and the `reason_code` of a failure |

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:00:04.300Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "status": "completed",
  "targets": [{ "language": "en", "status": "done" }, { "language": "it", "status": "failed", "reason_code": "pair_unsupported" }]
}
```

### `translation_canceled`

Sent once a cancellation has been applied, by the API or by the order `cancel_translation`. It carries only `request`.

```json
{
  "uuid": "0f4e8a7b-1c2d-4e5f-9a8b-7c6d5e4f3a2b",
  "fired_at": "2026-12-11T09:03:10.000Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b", "reference": "example-100002" }
}
```

### `notification_generated`

An operational alert, sent in the same transaction in which a job of the queue ends in failure.

| Field | Meaning |
|---|---|
| `notification.kind` | `translation_job_failed` |
| `notification.severity` | `error` |
| `notification.details_version` | `1` |
| `notification.details` | `job_type`; `request_uuid`, `target_language` and `block` when they apply; `reason_code`; `attempts` |

```json
{
  "uuid": "9a76b421-bd29-4f66-bc8a-821005a36844",
  "fired_at": "2026-12-11T09:12:44.010Z",
  "notification": {
    "kind": "translation_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSLATION_BLOCK", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "target_language": "en", "block": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

## Endings of a request

A request ends with exactly one of these:

| Event | Meaning |
|---|---|
| `translation_request_completed` | Every language ended; `status` and `partial` say whether all, some or none are done |
| `translation_failed` without `target_language` | The whole request failed: its plan ran out of attempts, or an order was over the limits |
| `translation_canceled` | It was canceled |
