---
title: How it works
summary: The life of a translation from the request to its end, every status, the processes and jobs that move it, the events it publishes and what happens on failures and restarts.
order: 10
---

This page follows one request from the moment it arrives until it ends. It names every status, every job and every event, and says what happens when something fails.

## The path of a request

```text
requester ──POST /v1/translations or order translate_content──► api / subscriber ──► request + TRANSLATION_PLAN
worker ──TRANSLATION_PLAN──► engine: routes; pieces copied, left or cut into blocks per target language
worker ──TRANSLATION_BLOCK (in parallel)──► engine: translate the block             ──► translation_started
worker ──TRANSLATION_ASSEMBLY (per language)──► content rebuilt, fingerprint, result ──► translation_completed
       the last language to end closes the request                                  ──► translation_request_completed
```

### 1. Arrival

A request arrives through the API (`POST /v1/translations`) or as the order `translate_content` read by the `subscriber`. Both go through the same code, so the same body gives the same result whichever way it comes.

The service first takes the content apart into pieces (see [Content kinds](page:concepts/content-kinds)) and checks the limits: the number of target languages (`MAX_TARGETS`), of pieces (`MAX_UNITS`), of characters (`MAX_CHARACTERS`) and of characters in one piece (`UNIT_MAX_CHARACTERS`).

- Through the API, content over a limit is refused with `422 content_too_large` and nothing is stored.
- Through an order, the request is stored already `failed` and `translation_failed` is published, because whoever sent the order is waiting for an event.

If `request.uuid` already exists, nothing new is created: the API answers `200` with the request as it is. In one database transaction the service stores the request in the status `queued`, one entry per target language in the status `pending`, and a `TRANSLATION_PLAN` job.

### 2. Plan

A `worker` takes the plan and moves the request to `planning`. It asks the engine for its routes, the model it uses for each pair of languages. Then, for every target language:

| Piece | What happens |
|---|---|
| Already in the target language | Copied as it is, and counted in `copied` |
| In a language with a route into the target language | Translated |
| In a secondary language without a route into the target language | Left as it is, and counted in `untranslated` |

If no route translates the main language into a target language, that language fails at once with `pair_unsupported`, and the others go on.

The pieces to translate are cut into *blocks* of at most `BLOCK_UNITS` pieces (200 by default), each of one source language. In one transaction the request moves to `translating`, each target language moves to `translating` with its number of blocks, each block is stored with the pieces it sends to the engine, and one `TRANSLATION_BLOCK` job is queued per block. A language with nothing to translate moves straight to `assembling`. While the engine cannot be read, the request stays `planning` and says so in `waiting_for`.

### 3. Blocks

Blocks are independent: any worker takes any block, in any order, several at once. For each block the worker reads the block alone, never the whole content, moves it to `translating` while it is in the engine, and sends its pieces to the engine, which translates them with the route of their pair and answers with one translation per piece. The first block of a request publishes `translation_started` and stamps `started_at`.

An answer is kept when it has one translation per piece. The pieces the engine names as broken, after it tried each of them twice, are kept as it left them (empty, or the original when it is a single short word) and listed in the `review` of their language, so that a few unusable pieces do not fail a whole language and whoever asked can decide what to do with them. A short answer, or broken items the engine does not name, is asked again, spending an attempt, up to `BLOCK_BROKEN_RETRIES` times (2 by default); then the language fails with `translation_broken`.

When the last block of a language is done, the language moves to `assembling` and the worker queues the `TRANSLATION_ASSEMBLY` job of that language.

### 4. Assembly

The assembly of a language puts every translated piece back in its place and builds a content of the same kind as the one asked for: the same texts, the same segments with their times, or the same document with its markup, and cuts it into events. What can fail for good is checked first: a result that does not fit in events of `EVENT_MAX_BYTES` fails the language at once with `content_too_large`. Then, in one transaction:

- the result is stored with its fingerprint, until `RESULT_RETENTION_HOURS` (168 hours, seven days, by default);
- the blocks of the language keep their rows, `done`, without their texts;
- `translation_completed` is published with the whole translated content, in ordered parts when it does not fit in one event (`EVENT_MAX_BYTES`);
- the language moves to `done`.

### 5. End

When the last open language ends, the request ends:

| Ending | When | Event |
|---|---|---|
| `completed` | Every language is `done` | `translation_request_completed` with `status: completed`, `partial: false` and the outcome of each language |
| `partially_completed` | Every language has ended, some are `done` and some failed | `translation_request_completed` with `status: partially_completed` and `partial: true` |
| `failed` | Every language has ended and none is `done` | `translation_request_completed` with `status: failed` and a `failure` that sums up those of the languages |
| `failed` | The plan itself could not be done, or an order was over the limits | `translation_failed` without `target_language` |
| `canceled` | Somebody canceled it | `translation_canceled` |

A request ends with exactly one of these three events. When it ends, its content is deleted; only the results stay, until their retention.

## Statuses

| Request | Meaning |
|---|---|
| `queued` | Stored; its plan waits for a worker |
| `planning` | A worker is deciding its routes and blocks |
| `translating` | Its blocks and assemblies are being done |
| `completed` | Ended with every language done |
| `partially_completed` | Ended with some languages done and some failed |
| `failed` | Ended with no language done; `failure` always says why |
| `canceled` | Canceled before it ended, or before it arrived; what was left of it is erased |

An open request also says in `waiting_for` what it waits for besides its own work: `none`, `engine_capacity` (the engine is full, or loading the model of a route) or `engine_unavailable` (the engine does not answer). It is `none` once the request ends.

| Target language | Meaning |
|---|---|
| `pending` | Waiting for the plan |
| `translating` | Its blocks are being translated; `blocks.done` of `blocks.total` says how far |
| `assembling` | Every block is translated; its content is being put back together |
| `done` | Its result can be read |
| `failed` | It could not be translated; `failure.reason_code` says why |
| `canceled` | Its request was canceled before it ended |

| Block | Meaning |
|---|---|
| `pending` | Waiting for a worker, or to be asked again |
| `translating` | In the engine now |
| `done` | Translated |
| `failed` | Its language failed before it was translated |
| `canceled` | Its request was canceled before it was translated |

Blocks are not shown by the API; `blocks.done` of `blocks.total` counts them. `GET /v1/translations/{uuid}` shows the request and its languages, with the history of the request: every status it went through and when, by the clock of the database.

## Processes and jobs

| Job | Run by | What it does | At once per worker |
|---|---|---|---|
| `TRANSLATION_PLAN` | `worker` | Routes, copied and left pieces, blocks | `WORKER_PLAN_CONCURRENCY` (2) |
| `TRANSLATION_BLOCK` | `worker` | One block, through the engine | `WORKER_CONCURRENCY` (8) |
| `TRANSLATION_ASSEMBLY` | `worker` | The result of one language | 2 |
| `RETENTION_CLEANUP` | `worker` | Deletes what has passed its retention | 1 |

The other processes do not run jobs: the `api` stores requests and reads them, the `subscriber` stores the requests of the orders, and the `publisher` sends the events of the outbox to the message bus.

Jobs are claimed in order of priority (`high`, then `normal`, then `low`) and then of age. A request asked for through the API goes before every request that arrived as an order on the bus, whatever their priorities; work already running is not stopped, the next free slot goes to it. A job is held under a *lease*, a reservation that the worker renews while it works; several workers never take the same job.

## Translating at once

`POST /v1/translate` does not use the queue. The `api` checks the limits (`IMMEDIATE_MAX_TEXTS` and `IMMEDIATE_MAX_CHARACTERS`), sends the texts to the engine as one block and answers with the translations. Nothing is stored. When the two languages are the same, the texts come back as they are, with the route `copy`. A full engine answers `503 engine_busy`; see [Translate short texts at once](page:guides/translate-texts-now).

## Cancellation

`DELETE /v1/translations/{uuid}` or the order `cancel_translation` cancels a request that is still `queued`, `planning` or `translating`. In one transaction the request moves to `canceled`, the languages still open move to `canceled`, the blocks not translated move to `canceled` and every block loses its texts, the jobs still queued are withdrawn (`CANCELED`, with the reason in `details.lastReason`), the content and the results are deleted, and `translation_canceled` is published. A request that has already ended (`completed`, `partially_completed`, `failed` or `canceled`) stays exactly as it is, results included.

An order to cancel may arrive before the order that asks for the request. The service then stores a canceled request with that `uuid`, and the later order creates no work.

## Failures and restarts

| What fails | What happens |
|---|---|
| The engine is full | It answers `429` with `Retry-After: 2`. The block goes back to the queue for 2 to 3 seconds, without spending an attempt, and the request says `waiting_for: engine_capacity` |
| The engine is loading the model of the route | It answers `409 model_not_resident`. The block waits like a full engine; after `ENGINE_NOT_RESIDENT_LIMIT` answers in a row (30 by default) the language fails with `model_not_resident` |
| The engine cannot be used: no answer, a call longer than `ENGINE_TIMEOUT_MS` (30 minutes, from the moment it is sent to the end of its answer), a gateway error (`502`, `503`, `504`), or a token or path it does not take (`401`, `403`, `404`) | The job waits without spending an attempt, and the request says `waiting_for: engine_unavailable`. It asks again every 5 seconds during `ENGINE_UNAVAILABLE_GRACE_MS` (5 minutes) from its own first unanswered call, then every 30 seconds. How long it waits in all is the ceiling of the worker; past it the job fails like one out of attempts, with `engine_unavailable` |
| The engine answers with an error of its own (`500`), or refuses a call it says may work later | The attempt is spent and the job is tried again after a random wait: up to 2 seconds after the first attempt, up to 4 after the second, up to 8 after the third, doubling each time, at most 15 minutes |
| The engine refuses a call it says cannot work again (`retryable: false`), whatever the code | The language fails at once with the code of the engine, for example `invalid_request` |
| The engine has no route for the pair of a block | The language fails with `pair_unsupported` |
| The engine cannot produce a usable translation of some pieces | They are left empty and listed in the `review` of their language, which ends `done`. The language fails with `translation_broken` only when every piece of a call is broken, or after `BLOCK_BROKEN_RETRIES` answers that are short. See [Segments and alignment](page:concepts/segments-and-alignment) |
| Any other error inside a job, such as a database error | The attempt is spent and the job is tried again with the same growing wait |
| A job spends its last attempt | The attempt that reaches `WORKER_MAX_ATTEMPTS` (10 by default) ends the job `FAILED`. With the default, the waits between the attempts add up to about 8.5 minutes on average and at most about 17 minutes, so a job rides out an engine that restarts or is updated. When the last attempt is spent, a block or an assembly fails its language, a plan fails the whole request. The reason is `engine_unavailable` when an attempt of the job failed because of the engine, `retries_exhausted` otherwise. `notification_generated` is published |
| A worker dies | Its jobs stay reserved until their *lease* (the reservation, five minutes with the default settings) expires; another worker then takes them, and the lost run counts as an attempt, so a job that keeps stopping its worker fails at `WORKER_MAX_ATTEMPTS`. A late result of the dead worker is discarded: only the worker that holds the lease can write it |
| A job keeps waiting | Every wait is counted from the first one; after six hours of waits the job fails and says what it was waiting for |
| Two languages end at the same moment | The row of the request is locked before it is closed, so exactly one of them closes it. Every change to a request, its languages or its blocks locks the request first, so two of them never wait for each other in a cycle |
| An order cannot be applied | Each order of a batch is applied in a savepoint of its own: the others are kept, and that one spends an attempt and comes back later. At its last attempt a `translate_content` becomes a failed request with `translation_failed` (`retries_exhausted`), and `notification_generated` is published |
| An order holds a text that cannot be stored (NUL, half of a surrogate pair) | Its request fails at once with `content_invalid` and `translation_failed`. Through the API the same content answers `422 content_invalid` |
| The message bus is down | Events wait in the outbox and orders wait in the broker. Nothing is lost |
| The API restarts | Requests are already stored; nothing is lost |
| The engine restarts | Blocks in flight fail to connect and wait for it without spending attempts; the engine reloads its models and serves again |

A failed language never holds back the others: the request ends `partially_completed` if at least one language is done and another failed.

## What the service keeps and for how long

| Data | Kept until |
|---|---|
| The content of a request | The request ends |
| The texts of the blocks of a language | Its assembly, a failure or a cancellation; the rows of the blocks stay, with their status, as long as the request |
| The result of a language | `RESULT_RETENTION_HOURS` after it was done (168 hours), or a cancellation of the request before it ended |
| The request, its languages and its history | `RETENTION_REQUEST_DAYS` after it ended (30 days) |
| Jobs, calls to the engine, audit, messages, metrics | Their own `RETENTION_*` variable; see [Operations](page:guides/operations) |
