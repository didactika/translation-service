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

The pieces to translate are cut into *blocks* of at most `BLOCK_UNITS` pieces (400 by default), each of one source language. In one transaction the request moves to `translating`, each target language moves to `translating` with its number of blocks, and one `TRANSLATION_BLOCK` job is queued per block. A language with nothing to translate goes straight to its assembly.

### 3. Blocks

Blocks are independent: any worker takes any block, in any order, several at once. For each block the worker sends its pieces to the engine, which translates them with the route of their pair and answers with one translation per piece. The first block of a request publishes `translation_started` and stamps `started_at`.

When the last block of a language is done, the worker queues the `TRANSLATION_ASSEMBLY` job of that language.

### 4. Assembly

The assembly of a language puts every translated piece back in its place and builds a content of the same kind as the one asked for: the same texts, the same segments with their times, or the same document with its markup. The language moves to `assembling` and then, in one transaction:

- the result is stored with its fingerprint, until `RESULT_RETENTION_HOURS` (168 hours, seven days, by default);
- the blocks of the language are deleted;
- `translation_completed` is published with the whole translated content, in ordered parts when it does not fit in one event (`EVENT_MAX_BYTES`);
- the language moves to `done`.

### 5. End

When the last open language ends, the request ends:

| Ending | When | Event |
|---|---|---|
| `completed` | Every language has ended and at least one is `done` | `translation_request_completed` with `status: completed` and the outcome of each language |
| `failed` | Every language has ended and none is `done` | `translation_request_completed` with `status: failed` |
| `failed` | The plan itself could not be done, or an order was over the limits | `translation_failed` without `target_language` |
| `canceled` | Somebody canceled it | `translation_canceled` |

A request ends with exactly one of these three events. When it ends, its content is deleted; only the results stay, until their retention.

## Statuses

| Request | Meaning |
|---|---|
| `queued` | Stored; its plan waits for a worker |
| `planning` | A worker is deciding its routes and blocks |
| `translating` | Its blocks and assemblies are being done |
| `completed` | Ended with at least one language done |
| `failed` | Ended with no language done |
| `canceled` | Canceled; what was left of it is erased |

| Target language | Meaning |
|---|---|
| `pending` | Waiting for the plan |
| `translating` | Its blocks are being translated; `blocks.done` of `blocks.total` says how far |
| `assembling` | Its content is being put back together |
| `done` | Its result can be read |
| `failed` | It could not be translated; `failure.reason_code` says why |
| `canceled` | Its request was canceled before it ended |

`GET /v1/translations/{uuid}` shows both, with the history of the request: every status it went through and when, by the clock of the database.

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

`DELETE /v1/translations/{uuid}` or the order `cancel_translation` cancels a request in any status but `canceled`. In one transaction the request moves to `canceled`, the languages still open move to `canceled`, its blocks, content and results are deleted, and `translation_canceled` is published. Jobs that were already queued find the request canceled and do nothing. A request that had completed can be canceled too: its results are erased.

An order to cancel may arrive before the order that asks for the request. The service then stores a canceled request with that `uuid`, and the later order creates no work.

## Failures and restarts

| What fails | What happens |
|---|---|
| The engine is full | It answers `429` with `Retry-After: 2`. The block goes back to the queue for 2 to 3 seconds, without spending an attempt, as often as needed |
| The engine does not answer, takes longer than `ENGINE_TIMEOUT_MS` (30 minutes), answers with an error of its own (`5xx`), or refuses the call for another reason than the two below | The attempt is spent and the job is tried again after a random wait: up to 2 seconds after the first attempt, up to 4 after the second, up to 8 after the third, doubling each time, at most 15 minutes |
| The engine has no route for the pair of a block | The language fails with `pair_unsupported` |
| The engine cannot produce a usable translation | The language fails with `translation_broken`. See [Segments and alignment](page:concepts/segments-and-alignment) |
| Any other error inside a job, such as a database error | The attempt is spent and the job is tried again with the same growing wait |
| A job spends its last attempt | The attempt that reaches `WORKER_MAX_ATTEMPTS` (10 by default) ends the job `FAILED`. With the default, the waits between the attempts add up to about 8.5 minutes on average and at most about 17 minutes, so a job rides out an engine that restarts or is updated. When the last attempt is spent, a block or an assembly fails its language, a plan fails the whole request. The reason is `engine_unavailable` when an attempt of the job failed because of the engine, `retries_exhausted` otherwise. `notification_generated` is published |
| A worker dies | Its jobs stay reserved until their *lease* (the reservation, five minutes with the default settings) expires; another worker then takes them, and the lost run counts as an attempt, so a job that keeps stopping its worker fails at `WORKER_MAX_ATTEMPTS`. A late result of the dead worker is discarded: only the worker that holds the lease can write it |
| A job keeps waiting | Every wait is counted from the first one; after six hours of waits the job fails and says what it was waiting for |
| Two languages end at the same moment | The row of the request is locked before it is closed, so exactly one of them closes it |
| The message bus is down | Events wait in the outbox and orders wait in the broker. Nothing is lost |
| The API restarts | Requests are already stored; nothing is lost |
| The engine restarts | Blocks in flight fail to connect and are tried again, each failure spending an attempt; the engine reloads its models and serves again |

A failed language never holds back the others: the request completes if at least one language is done.

## What the service keeps and for how long

| Data | Kept until |
|---|---|
| The content of a request | The request ends |
| The blocks of a language | Its assembly, a failure or a cancellation |
| The result of a language | `RESULT_RETENTION_HOURS` after it was done (168 hours), or a cancellation |
| The request, its languages and its history | `RETENTION_REQUEST_DAYS` after it ended (30 days) |
| Jobs, calls to the engine, audit, messages, metrics | Their own `RETENTION_*` variable; see [Operations](page:guides/operations) |
