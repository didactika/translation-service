---
title: Errors
summary: Every problem code the HTTP API answers and every reason a translation or one of its languages fails, what each means, whether it is worth trying again and what to do.
order: 40
---

The service reports two kinds of failure: an HTTP call refused with a *problem*, and a translation, or one of its target languages, that ends `failed` with a *reason code*. This page lists both.

## The shape of a problem

Every refused call answers with the content type `application/problem+json`:

```json
{
  "type": "https://translation.example.org/problems/result-not-ready",
  "title": "Conflict",
  "status": 409,
  "code": "result_not_ready",
  "detail": "The translation into en is translating; a result exists only once it is done."
}
```

| Field | Meaning |
|---|---|
| `type` | An address built from `PUBLIC_BASE_URL` and the code |
| `title` | The usual name of the HTTP status, for people |
| `status` | The HTTP status |
| `code` | A stable code, written for programs. Decide on this field |
| `detail` | What happened, in words. It may change between versions |

A problem never carries a stack trace or internal data.

## Problem codes

| Status | `code` | Meaning | Try again? | What to do |
|---|---|---|---|---|
| 400 | `invalid_request` | A body, path or query does not match the contract, or holds a field or a query parameter that is not in it, or a `cursor` the service did not write; `page` and `limit` are written in decimal digits only. `detail` names the first problem | No | Correct the call |
| 401 | `unauthorized` | No credential, or the key or token is not valid, is revoked or has expired | No | Use a valid credential |
| 403 | `insufficient_scope` | The credential lacks the scope of the route; `detail` names it | No | Use a credential with that scope |
| 404 | `not_found` | The translation or the target language does not exist, or belongs to another requester (to cancel, also with `translations:read_all`); or the route does not exist, or does not take that method | No | Check the `uuid`, the language, the route and the method |
| 409 | `request_uuid_taken` | Another requester already used this `request.uuid`, also when the caller may read every request (`translations:read_all`) | No | Use another uuid |
| 409 | `result_not_ready` | The target language is not `done`; `detail` says its status | Yes, later | Wait until the language is `done`, or read its failure |
| 410 | `result_expired` | The result passed `RESULT_RETENTION_HOURS`: it is gone from its `expires_at` on, even before it is deleted | No | Ask for the translation again |
| 410 | `result_canceled` | The translation was canceled before it ended; its results were deleted | No | Ask for the translation again if you still need it |
| 410 | `result_failed` | This language failed; it has no result and will have none. Its `failure` says why | No | Read the failure of the language |
| 413 | `payload_too_large` | The body is larger than `BODY_LIMIT_BYTES` | No | Split the content |
| 415 | `unsupported_media_type` | The body is not sent as JSON | No | Send `content-type: application/json` |
| 422 | `content_invalid` | The content, or `request.reference`, holds a character that cannot be stored (NUL, U+0000, or half of a surrogate pair), or cannot be taken apart | No | Remove those characters |
| 422 | `content_too_large` | Over `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` or `UNIT_MAX_CHARACTERS`, or, for `POST /v1/translate`, over `IMMEDIATE_MAX_TEXTS` or `IMMEDIATE_MAX_CHARACTERS` | No | Split the content, or use `POST /v1/translations` |
| 422 | `format_unsupported` | The `format` asked for does not fit the kind of content | No | Use `json` or `text` |
| 422 | `pair_unsupported` | `POST /v1/translate`: no route for the pair | No | Check `GET /v1/languages` |
| 422 | `translation_broken` | `POST /v1/translate`: every text came out broken, even after a second try. A single text that stays broken comes back empty instead | No | Check the texts |
| 422 | Another code of the engine, such as `unauthorized` or `invalid_request` | `POST /v1/translate`: the engine refused the call; the code is the one of the engine, listed below | No | Tell whoever runs the service: with `unauthorized`, the API and the engine do not share the same token |
| 429 | `rate_limited` | More than `RATE_LIMIT_PER_MINUTE` calls in a minute from this identity, to every route together, or more failed authentications from this address, which then is refused before any credential is checked. The health routes are not counted | Yes, later | Slow down |
| 500 | `internal_error` | An unexpected error; the API writes it to its log | Yes | Tell whoever runs the service if it repeats |
| 503 | `engine_busy` | `POST /v1/translate`: every slot of the engine is busy | Yes, in a few seconds | Try again |
| 503 | `engine_unavailable` | The API cannot reach the engine | Yes, later | Tell whoever runs the service if it lasts |

`GET /health/ready` answers `503` with a JSON body of its own, `{"status": "unavailable", "checks": {"database": "unavailable"}}`, not with a problem.

## Reasons a translation fails

A target language that fails, or a whole request that fails, carries a `failure`:

```json
{ "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
```

It appears in `GET /v1/translations/{uuid}`, in `targets[].failure` for a language and in `failure` for the whole request, and in the event `translation_failed`. `retryable` says whether asking again, with a new `request.uuid`, can work; `attempts` is how many times the job was tried.

| `reason_code` | Fails | Meaning | `retryable` | What to do |
|---|---|---|---|---|
| `pair_unsupported` | A language | No route translates the main language into this language | No | Choose a model that covers the pair; see [Choose a model](page:guides/choose-a-model) |
| `translation_broken` | A language | All the translations of a block came out broken, even after a second try. Some broken pieces do not fail the language: they are listed in its `review` | No | Check the text: noise, repetitions or text that is not language |
| `content_too_large` | The request, through an order; or a language | The content of an order is over the limits (through the API the same case is refused with `422`); or the translation of a language does not fit in events of `EVENT_MAX_BYTES` | No | Split the content |
| `content_invalid` | The request, through an order | The content of an order holds a character that cannot be stored (NUL or half of a surrogate pair). Through the API the same case is refused with `422` | No | Remove those characters |
| `model_not_resident` | A language | The engine answered `ENGINE_NOT_RESIDENT_LIMIT` times in a row that the model of the route is not loaded | No | Tell whoever runs the service: the routes name a model the engine does not load |
| Another code of the engine, such as `invalid_request` | A language | The engine refused the call and said asking again cannot work | No | Tell whoever runs the service |
| `engine_unavailable` | A language, or the request | The job ran out of attempts (`WORKER_MAX_ATTEMPTS`, 10 by default) after errors of the engine, or waited for an engine that does not answer longer than the worker allows | Yes | Ask again once the engine works |
| `retries_exhausted` | A language, the request, or an order | The job ran out of attempts for other reasons, such as errors of the database | Yes | Ask again; tell whoever runs the service |
| `targets_failed` | The request | Every language failed, with different codes; each language carries its own | Depends | Read the failure of each language |

A language fails alone: the others go on. The request ends `completed` when every language is done, `partially_completed` when some are done and some failed, and `failed`, with a `failure`, when none is done. The whole request also fails when its plan runs out of attempts, or when an order is over the limits or cannot be stored.

In `translation_request_completed`, each failed language carries its `reason_code`.

## Codes of the engine

These codes travel between the control plane and the engine and do not reach a requester as such. They appear in the logs of the worker and in the log of the calls to the engine.

| Status | `code` | Meaning | What the control plane does |
|---|---|---|---|
| 429 | `engine_full` | Every slot is busy; `Retry-After: 2` | The block waits and comes back without spending an attempt; `POST /v1/translate` answers `503 engine_busy` |
| 422 | `pair_unsupported` | No route for the pair | The language fails |
| 422 | `translation_broken` | The translation came out broken | The language fails |
| 409 | `model_not_resident` | The model of the route is being loaded | The block waits without spending an attempt; after `ENGINE_NOT_RESIDENT_LIMIT` answers in a row the language fails |
| 400 | `invalid_request` | The call is malformed, or over `ENGINE_MAX_ITEMS` or `ENGINE_MAX_ITEM_CHARS` (`retryable: false`) | The language fails at once with this code |
| 4xx | Any other code with `retryable: false` | The engine refused the call and says asking again cannot work | The language fails at once with this code |
| 4xx | Any other code with `retryable: true` | The engine refused the call and says it may work later | Tried again |
| 401, 403, 404 | `unauthorized`, `not_found`… | The token does not match, or no such route of `engine/v1`: the engine cannot be used as configured | Waited for |
| 500 | `engine_error` | The engine failed while translating | Tried again |
| 502, 503, 504, none | `engine_unavailable` | No answer, a closed connection, a gateway error, or a call longer than `ENGINE_TIMEOUT_MS` from the moment it is sent to the end of its answer | Waited for |

"Tried again" means that the attempt is spent and the job comes back after a random wait: up to 2 seconds after the first attempt, up to 4 after the second, up to 8 after the third, doubling each time, at most 15 minutes. The attempt that reaches `WORKER_MAX_ATTEMPTS` (10 by default) ends the job: its language, or its request for a plan, fails with `engine_unavailable`, and `notification_generated` is published.

"Waited for" means that no attempt is spent: the job asks again every 5 seconds during `ENGINE_UNAVAILABLE_GRACE_MS` from its own first unanswered call, then every 30 seconds, and the request says `waiting_for: engine_unavailable`. How long a job waits in all is the ceiling of the worker; past it, its language, or its request for a plan, fails with `engine_unavailable`. See [How it works](page:concepts/how-it-works).
