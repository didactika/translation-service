---
title: API
summary: Every endpoint of the HTTP API with its method, path, scope, what it does, its main parameters and answers, grouped by topic.
order: 20
---

The HTTP API is version 1, under `/v1`, plus two health routes. The [OpenAPI document](asset:api/openapi.yaml) is the contract, with every field and an example of every answer; the tests of the service check it against the contract.

## Conventions

| Topic | Rule |
|---|---|
| Credential | `Authorization: Bearer <service key or JWT>` on every route but `/health/live` and `/health/ready` |
| Bodies | JSON. A field that is not in the contract is refused with `400 invalid_request` |
| Identifiers | Every identifier that is a uuid is called `uuid`; no internal database identifier is ever returned |
| Times | ISO 8601 in UTC with milliseconds, such as `2026-12-11T09:00:01.000Z`; segment times in whole milliseconds |
| Language codes | Two or three lower-case letters, ISO 639-1 where it exists, with an optional region: `es`, `pt-br` |
| Lists | HAL, as @didactika/prisma-autoread writes it: `page`, `limit` or `cursor` in; `data`, `pagination` and `_links` out |
| Errors | `application/problem+json` with a stable `code`; see [Errors](page:reference/errors) |
| Limits | `RATE_LIMIT_PER_MINUTE` calls per identity, over every route together; above it, `429 rate_limited`. The health routes are not counted |
| Headers of every answer | `cache-control: no-store`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer` and a restrictive `content-security-policy` |

## Translations

| Method and path | Scope | What it does |
|---|---|---|
| `POST /v1/translations` | `translations:write` | Asks for a translation |
| `GET /v1/translations` | `translations:read` | Lists translations, newest first |
| `GET /v1/translations/{uuid}` | `translations:read` | Reads a translation: status, history and the state of each target language |
| `DELETE /v1/translations/{uuid}` | `translations:write` | Cancels a translation and erases what is left of it |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `translations:read` | Reads the result of one target language |

Without `translations:read_all`, every route of this group sees only the translations of the identity that calls.

### `POST /v1/translations`

The same body as the order `translate_content`, without its envelope.

| Field | Required | Meaning |
|---|---|---|
| `request.uuid` | No | Your uuid for the request; the service creates one when it is left out |
| `request.reference` | No | Free text of yours, at most 200 characters, given back unchanged. No secrets or personal data |
| `request.priority` | No | `high`, `normal` (default) or `low` |
| `source_language` | Yes | The main language |
| `target_languages` | Yes | At least one; at most `MAX_TARGETS`. A repeated language is counted once |
| `content` | Yes | `{ "type": "texts", "items": [...] }`, `{ "type": "segments", "items": [...] }` or `{ "type": "document", "format": "...", "text": "..." }`, with `format` one of `plain`, `markdown` and `html`. See [Content kinds](page:concepts/content-kinds) |

| Answer | When |
|---|---|
| `201` | The request was stored and queued. The body is the translation, in the status `queued` |
| `200` | The `request.uuid` already existed: the body is that translation as it is, and no new work was created |
| `400 invalid_request` | The body does not match the contract |
| `409 request_uuid_taken` | Another requester already used this `request.uuid`, also when the caller has `translations:read_all` |
| `422 content_too_large` | Over `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` or `UNIT_MAX_CHARACTERS`; nothing is stored |

### `GET /v1/translations`

| Parameter | Meaning |
|---|---|
| `status` | `queued`, `planning`, `translating`, `completed`, `partially_completed`, `failed` or `canceled` |
| `reference` | Exactly this `request.reference` |
| `page` | The page, from 1; 1 by default; not with `cursor` |
| `limit` | 1 to 200; 50 by default |
| `cursor` | The `pagination.nextCursor` of the previous page; not with `page` |

Answers `200` in HAL: `data`, the translations of the page; `pagination`, with `page`, `limit`, `hasNext`, `hasPrev`, and `total` and `totalPages` by page or `nextCursor` by cursor (a list read by cursor is not counted); and `_links`, with `self`, `first`, `last`, `prev` and `next` by page, or `self` and `next` by cursor. `page` with `cursor` answers `400 invalid_request`.

### `GET /v1/translations/{uuid}`

Answers `200` with the translation, or `404 not_found`. Its fields are described in [Follow and cancel](page:guides/follow-and-cancel).

### `DELETE /v1/translations/{uuid}`

Answers `202` with the translation in the status `canceled`. Open languages are canceled, the jobs still queued, its plan included, are withdrawn, and the content, the texts of the blocks and every result are deleted. A translation that has already ended (`completed`, `partially_completed`, `failed` or `canceled`) is answered `202` as it is, unchanged, results included. `404 not_found` when it does not exist or is not yours, also with `translations:read_all`, which reads the translations of others but never cancels them.

### `GET /v1/translations/{uuid}/targets/{language}/result`

| Parameter | Meaning |
|---|---|
| `format` | `json` (default), `vtt`, `srt` or `text` |

| Answer | When |
|---|---|
| `200` | The result: JSON, WebVTT (`text/vtt`), SubRip (`application/x-subrip`), plain text, or the document in its own content type |
| `404 not_found` | The translation or the language does not exist, or the translation is not yours |
| `409 result_not_ready` | The language is not `done` |
| `410 result_expired` | The result passed `RESULT_RETENTION_HOURS`: from its `expires_at` on, even before it is deleted |
| `410 result_canceled` | The translation was canceled before it ended |
| `410 result_failed` | This language failed and has no result |
| `422 format_unsupported` | `vtt` or `srt` for loose texts or a document |

See [Read the result](page:guides/read-the-result).

## Translating at once

| Method and path | Scope | What it does |
|---|---|---|
| `POST /v1/translate` | `translations:write` | Translates short loose texts while the call waits, and stores nothing |

| Field | Required | Meaning |
|---|---|---|
| `source_language` | Yes | The language of every text |
| `target_language` | Yes | The language to translate into |
| `texts` | Yes | At least one text; at most `IMMEDIATE_MAX_TEXTS` texts and `IMMEDIATE_MAX_CHARACTERS` characters in all |

| Answer | When |
|---|---|
| `200` | `source_language`, `target_language`, `texts` translated in the same order, and `route` with `model` and `score`. The model is `copy` when both languages are the same |
| `422 content_too_large` | Over the limits |
| `422 pair_unsupported` | No route for the pair |
| `422 translation_broken` | Every text came out broken; a text that alone stays broken comes back empty |
| `503 engine_busy` | Every slot of the engine is busy; try again in a few seconds |
| `503 engine_unavailable` | The engine does not answer |

See [Translate short texts at once](page:guides/translate-texts-now).

## Engine

| Method and path | Scope | What it does |
|---|---|---|
| `GET /v1/routes` | `translations:read` | Every pair the service translates, with the model and the score of its route |
| `GET /v1/languages` | `translations:read` | Every language, in alphabetical order, with the languages it translates into |
| `GET /v1/operations/engine` | `operations:read` | The capacity of the engine: cores, slots, free slots, threads per slot, batch in tokens, memory budget, the model chosen, the languages and the models loaded |

They answer `503 engine_unavailable` when the API cannot reach the engine. `GET /v1/routes` answers `items`, each with `source`, `target`, `model` and `score`; `GET /v1/languages` answers `items`, each with `language` and `targets`. See [Routes and models](page:concepts/routes-and-models) and [Blocks and capacity](page:concepts/blocks-and-capacity).

## Contracts

| Method and path | Scope | What it does |
|---|---|---|
| `GET /v1/openapi.json`, `GET /v1/openapi.yaml` | `translations:read` | The contract of this HTTP API (OpenAPI 3.1), in JSON or in YAML |
| `GET /v1/asyncapi.json`, `GET /v1/asyncapi.yaml` | `translations:read` | The contract of the messages of the service (AsyncAPI 3.0): the orders it takes and the events it publishes |

The service serves its own contracts, so that a client, a gateway or a documentation portal reads them from the deployment it is going to call. They are the files kept in `docs/api` of the repository. The `servers` of the OpenAPI document is the address of this deployment (`PUBLIC_BASE_URL`), so a tool that loads it calls the service it was read from. Whoever may read from the service may read its contracts. The routes answer `404` when the deployment does not carry the documents (`CONTRACTS_DIR`).

## Operations

| Method and path | Scope | What it does |
|---|---|---|
| `GET /v1/operations/queue` | `operations:read` | Work waiting and in progress, by job type |
| `GET /v1/operations/metrics` | `operations:read` | The figures of the last hour: messaging, queue and calls to the engine. With `Accept: text/plain`, in the text format of Prometheus |
| `GET /health/live` | None | `200` while the process runs |
| `GET /health/ready` | None | `200` when the database answers, `503` when it does not |

See [Operations](page:guides/operations).

## Answers common to every route

| Answer | When |
|---|---|
| `400 invalid_request` | A body, path or query does not match the contract, a query parameter the route does not take, or a `cursor` the service did not write; `detail` gives the first problem |
| `401 unauthorized` | No valid credential |
| `403 insufficient_scope` | The credential lacks the scope of the route |
| `413 payload_too_large` | The body is larger than `BODY_LIMIT_BYTES` |
| `415 unsupported_media_type` | The body is not sent as `application/json` |
| `429 rate_limited` | Too many calls from this identity, or too many failed authentications from this address |
| `500 internal_error` | An unexpected error; it is written to the log of the API |
