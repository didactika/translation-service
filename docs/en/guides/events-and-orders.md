---
title: Events and orders
summary: How to ask for translations through the message bus and receive the results as events, with the routing keys, a full example of each message, how large contents arrive in parts and the rules on ordering.
order: 70
---

Besides its HTTP API, the service speaks through a RabbitMQ message bus. An application can send it *orders* (messages that ask it to do something) and listen to its *events* (messages that tell what happened). The event of each finished language carries the whole translated content, so an application that listens never needs to call the API.

[Reference: events](page:reference/events) lists every field of every message; the [AsyncAPI document](asset:api/asyncapi.yaml) is the contract.

## What you need

| What | Where |
|---|---|
| A RabbitMQ broker | `RABBITMQ_URL` of the subscriber and the publisher. Use `amqps` |
| Events switched on | `EVENTS_ENABLED=true` in the API, the worker and the subscriber |
| The `subscriber` running | It reads the orders. Not needed if you only listen to events |
| The `publisher` running | It sends the events |
| The exchange | `EVENT_EXCHANGE`, a topic exchange, `events` by default |
| The namespace | `EVENT_NAMESPACE`, `translation` by default: the first part of every routing key |

With Docker Compose, the `events` profile starts the broker, the subscriber and the publisher; see [Installation](page:getting-started/installation).

## Routing keys

Every message travels on the exchange with the routing key `<EVENT_NAMESPACE>.<name>`, and its AMQP property `type` holds the same value. With the defaults:

| Routing key | Kind | Sent by | When |
|---|---|---|---|
| `translation.translate_content` | Order | You | You want texts, segments or a document translated |
| `translation.cancel_translation` | Order | You | You no longer want a translation, or want what is left of it erased |
| `translation.translation_started` | Event | The service | The first block of a request started |
| `translation.translation_completed` | Event | The service | One target language is done; carries its whole content, in ordered parts when needed |
| `translation.translation_failed` | Event | The service | One target language failed (with `target_language`), or the whole request (without it) |
| `translation.translation_request_completed` | Event | The service | Every target language of a request has ended |
| `translation.translation_canceled` | Event | The service | A cancellation was applied |
| `translation.notification_generated` | Event | The service | A background job ended in failure; meant for operators |

Every message is JSON. It starts with `uuid`, the identifier of the message, and `fired_at`, when it happened in ISO 8601 UTC with milliseconds, followed by objects in snake_case. Every event names its request with `request.uuid` and, when there was one, `request.reference`, and nothing else of the request.

## Ask for a translation

Publish on the exchange `events`, with the routing key `translation.translate_content` and the AMQP property `type` set to the same value:

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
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
}
```

The body is that of `POST /v1/translations` with the envelope `uuid` and `fired_at`. Two differences:

- `request.uuid` is required: it is how you recognise the events that answer your order.
- Content over the limits of the service is not refused: the request is stored as `failed` and `translation_failed` is published without `target_language`, with `content_too_large`, because you are waiting for an event.

Requests that arrive as orders belong to the identity `order`. Through the API they can be read only with the scope `translations:read_all`.

### What the subscriber does with an order

| Situation | What happens |
|---|---|
| The order is valid | The request is stored and its plan queued, as through the API. A `request.uuid` that already exists creates no new work |
| The same message is delivered twice | It is recorded in an inbox when it arrives, and a repeated delivery does nothing twice |
| The order does not follow its schema | It is acknowledged and logged, never retried: it would fail the same way again |
| Its signature or a sealed field does not pass the checks | It is acknowledged and logged as rejected, with the reason, never retried, and no event answers it. See the section on signing and checking the messages, below |
| The order cannot be stored, for example because the database does not answer | It goes to the queue `ORDER_RETRY_QUEUE` (`<ORDER_QUEUE>.retry` by default) and comes back after `ORDER_RETRY_DELAY_MS` (10 seconds). After `ORDER_MAX_ATTEMPTS` attempts (5) it goes to `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) |

The subscriber reads from `ORDER_QUEUE` (`translation.orders` by default), bound to the exchange with one exact routing key per order, taking up to `ORDER_PREFETCH` orders at once (16).

## Cancel

Publish `translation.cancel_translation`:

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

It does what `DELETE /v1/translations/{uuid}` does: open languages are canceled, content and results are erased, and `translation_canceled` is published; a translation that has already ended is left as it is. If the cancellation arrives before the order that asks for the request, the service stores a canceled request with that `uuid`, publishes `translation_canceled`, and the later `translate_content` creates no work.

## Listen to the events

Declare a queue of your own and bind it to the exchange with the routing keys you want. For a requester, these four tell every ending:

```text
translation.translation_completed
translation.translation_failed
translation.translation_request_completed
translation.translation_canceled
```

### The events of one request

A request into English and French that completes publishes:

1. `translation_started`, once, when its first block starts;
2. `translation_completed` for each language, as each one is done, in one event or in several parts;
3. `translation_request_completed`, once, when every language has ended.

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:01.400Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "translation": { "source_language": "es", "target_languages": ["en", "fr"], "kind": "segments", "units": 2 }
}
```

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

`metrics.duration_ms` is the time from the first block of the request to this language done.

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:00:05.010Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "status": "completed",
  "partial": false,
  "targets": [{ "language": "en", "status": "done" }, { "language": "fr", "status": "done" }]
}
```

A language that failed appears in `targets` with its reason, for example `{ "language": "it", "status": "failed", "reason_code": "pair_unsupported" }`. The request is `completed` when every language is done, `partially_completed` (with `partial: true`) when some are done and some failed, and `failed`, with a `failure`, when none is.

### A failed language

In an engine without a route from Spanish into Italian, a request into Italian publishes:

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:01.300Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "target_language": "it",
  "failure": { "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
}
```

With `target_language`, only that language failed and the others go on. Without it, the whole request failed and this is its last event:

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "content_too_large", "message": "The content has 60000 pieces to translate; at most 50000.", "retryable": false, "attempts": 0 }
}
```

## A content in several parts

No message is larger than `EVENT_MAX_BYTES` (1 MiB by default), measured as JSON in UTF-8. When the content of a language does not fit in one event, it is published as several `translation_completed` events for that language, its ordered parts. Each part carries:

- `part.index`, from 0, and `part.count`;
- the fingerprint of the whole content, `sha256`, and its size, `bytes`;
- its own run of items, or of whole lines of a document; a line too long for one event is cut inside.

```json
{
  "uuid": "c1e2f6f3-dd7d-4f0f-b0aa-25172d323c81",
  "fired_at": "2026-12-11T10:00:41.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "page-100004" },
  "target": {
    "language": "pt",
    "routes": [{ "source": "es", "model": "to_romance", "score": null }],
    "copied": 0,
    "untranslated": 0,
    "review": [],
    "item_count": 1,
    "sha256": "4c15577f5ef2946bc81eed0e0cab522a0a25d6d83a8d693b53cb39a221c7904e",
    "bytes": 2411530,
    "part": { "index": 1, "count": 2 },
    "content": { "type": "document", "format": "html", "text": "<p>Leia o <b>guia</b> antes de começar.</p>" }
  },
  "metrics": { "duration_ms": 40100 }
}
```

To rebuild the content:

1. Collect the events of the language until you have `part.count` of them.
2. Order them by `part.index`.
3. Join the `items` of the parts in that order, or the `text` of a document.
4. Compute the fingerprint as described in [Read the result](page:guides/read-the-result) and compare it with `sha256`.

## Ordering and repetition

- **No order between messages is agreed.** Events may arrive in another order than they happened. Keep the state of each request by `request.uuid` and of each language by `target.language`, and accept the parts of a language in any order.
- **One ending per request.** A request ends with exactly one of `translation_request_completed`, `translation_failed` without `target_language`, or `translation_canceled`. After a `translation_request_completed`, wait until you have every part of every language it lists as `done`.
- **Orders in any order.** A cancellation that arrives before its request leaves the request canceled.
- **Repetition.** An event may be delivered more than once. Its `uuid` identifies it: skip one you have already handled. A repeated order creates no new work.
- **An event exists if and only if its change was saved.** Events are written to an outbox in the same transaction as the change, and the publisher sends them afterwards. If the broker is down, they wait in the outbox.

The publisher reads the outbox every `PUBLISH_INTERVAL_MS` (2 seconds) and sends up to `PUBLISH_BATCH_SIZE` events at a time (100). Each event is sent as a persistent message with the content type `application/json`, the property `message-id` set to its `uuid` and a header `type` with its routing key; when the service signs, also the headers `x-signature-key` and `x-signature`.

## Alerts for operators

`notification_generated` tells that a background job ended in failure:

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

Route it to whoever runs the service. See [Operations](page:guides/operations).

## Sign and check the messages

Signing the messages is optional and off by default. [Security](page:concepts/security) explains what each layer protects against; this section shows how to turn them on. The messages of this service carry no field that needs sealing, so here the work is to sign what the service publishes and to check the orders it takes.

Every service that takes part has two key pairs:

| Key pair | The private key, kept by the service | The public key, given to the others |
|---|---|---|
| Signing, Ed25519 | `EVENT_SIGNING_KEY_FILE`: signs what the service publishes | `EVENT_TRUSTED_KEYS_FILE` of the services that take its messages |
| Encryption, X25519 | `EVENT_ENCRYPTION_KEY_FILE`: opens the fields sealed for the service | `EVENT_RECIPIENT_KEYS_FILE` of the services that seal fields for it |

### Step by step

1. Create the keys of the service. The command writes nothing anywhere; it only prints. `--namespace` is the `EVENT_NAMESPACE` of the service.

   ```bash
   docker run --rm ghcr.io/didactika/translation-service:1.0.0 node dist/main.keys.js --event-keys --namespace translation
   ```

   Outside the image, from a built copy, run `node dist/main.keys.js --event-keys --namespace translation`. It prints four parts:

   ```text
   EVENT_SIGNING_KEY_FILE of translation (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VwBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_TRUSTED_KEYS_FILE of the services that take its messages (fingerprint 5e0b7a92…):
   {
     "name": "translation",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA…\n-----END PUBLIC KEY-----\n",
     "types": ["translation.*"]
   }

   EVENT_ENCRYPTION_KEY_FILE of translation (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VuBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_RECIPIENT_KEYS_FILE of the services that seal fields for it (fingerprint c4d81f36…):
   {
     "namespace": "translation",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEA…\n-----END PUBLIC KEY-----\n"
   }
   ```

2. Put each part in its place:

   | Printed part | Where it goes |
   |---|---|
   | The signing private key | A file of its own from a secret of the platform, such as `/run/secrets/translation-service/event-signing.pem`. `EVENT_SIGNING_KEY_FILE` points at it in `api`, `worker` and `subscriber` |
   | The entry for `EVENT_TRUSTED_KEYS_FILE` | The `keys` list of the trusted keys file of every service that consumes the events of this service |
   | The encryption private key | Another file from a secret, such as `/run/secrets/translation-service/event-encryption.pem`, for `EVENT_ENCRYPTION_KEY_FILE`. This service expects no sealed field, so it may wait until one exists |
   | The entry for `EVENT_RECIPIENT_KEYS_FILE` | The recipient keys file of the services that would seal fields for this one. Keep it for when one exists |

3. Each requester creates its own keys with its own namespace and gives you the entry of its signing key. Add it to `EVENT_TRUSTED_KEYS_FILE` of this service, and change its `types`: the printed entry lets the key sign the types of its own namespace, which fits the events the requester publishes, but the orders it sends here carry the namespace of this service. List the orders it may send:

   ```json
   {
     "keys": [
       {
         "name": "example-requester",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAq3Vx…\n-----END PUBLIC KEY-----\n",
         "types": ["translation.translate_content", "translation.cancel_translation"]
       },
       {
         "name": "archive",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA9kLm…\n-----END PUBLIC KEY-----\n",
         "types": ["translation.cancel_translation"]
       }
     ]
   }
   ```

   A recipient keys file, in a service that seals fields for others, has this shape:

   ```json
   {
     "keys": [
       { "namespace": "translation", "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAf2Hc…\n-----END PUBLIC KEY-----\n" }
     ]
   }
   ```

4. Set the variables and restart `api`, `worker` and `subscriber`. Start by checking without refusing unsigned orders:

   ```bash
   EVENT_SIGNING_KEY_FILE=/run/secrets/translation-service/event-signing.pem
   EVENT_SIGNATURE_CHECK=verify
   EVENT_TRUSTED_KEYS_FILE=/run/secrets/translation-service/event-trusted-keys.json
   ```

5. Read the log of the subscriber: a refused order is logged as `Rejected the message <type> <id>: <reason>`. Once every requester signs its orders, set `EVENT_SIGNATURE_CHECK=require` and restart again.

The events of the service now carry the headers `x-signature-key` and `x-signature`; [Reference: events](page:reference/events) describes them. To change a key later, follow the rotation in [Security](page:concepts/security).

### Signing without this service's code

A requester written in another language signs as follows:

| Step | How |
|---|---|
| Signature | Ed25519 over the canonical JSON, keys sorted at every level and no spaces, of `{"message_id", "payload", "type"}`: the AMQP property `message_id`, the whole body and the AMQP property `type`. Send it in base64url in `x-signature`, and the fingerprint of the key in `x-signature-key` |
| Fingerprint | The first 16 bytes of the SHA-256 of the raw 32-byte public key, in lower-case hexadecimal |

The service itself sets the AMQP `message_id` of every message to its `uuid`; doing the same keeps both in step.

### Settings

| Variable | Default | Process | Meaning |
|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | | `api`, `worker`, `subscriber` | Ed25519 private key that signs what the service publishes |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify` or `require`: how the signatures of orders are checked |
| `EVENT_TRUSTED_KEYS_FILE` | | `api`, `worker`, `subscriber` | Trusted public keys and the types each may sign |
| `EVENT_RECIPIENT_KEYS_FILE` | | `api`, `worker`, `subscriber` | Public keys of the receivers that fields are sealed for |
| `EVENT_ENCRYPTION_KEY_FILE` | | `api`, `worker`, `subscriber` | X25519 private keys that open the fields sealed for the service |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `require` rejects an order whose expected sealed fields come in clear; this service expects none |

Every variable is described in [Environment variables](page:reference/environment-variables).
