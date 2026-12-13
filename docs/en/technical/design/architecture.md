---
title: Architecture
summary: The processes of the service and how they talk, the modules of the control plane, the parts of the translation engine, the life of a request and what happens when a part fails.
order: 10
---

# Architecture

The service has two halves. The *control plane*, written in TypeScript with NestJS, receives the requests, keeps the queue of work and publishes the events. The *translation engine*, written in Python, is the only part that touches models. The two talk over HTTP, through an internal API called `engine/v1`, with a shared token.

## Processes

The control plane is one image that runs as four processes. Each process loads only the modules it uses and validates only the variables it reads; the subscriber does not even know the engine exists. The engine has its own image, and a migration image prepares the database.

![The processes of the service and what each one talks to](./architecture-processes.svg)

| Process | Entry point | What it does | Talks to |
|---|---|---|---|
| `api` | `dist/main.api.js` | Serves the HTTP API: asks for, follows, reads and cancels translations; translates short texts at once; operations routes | The database; the engine, for immediate translations, routes and capacity |
| `subscriber` | `dist/main.subscriber.js` | Consumes the orders from the message bus and turns them into requests | The message bus; the database |
| `worker` | `dist/main.worker.js` | Takes jobs from the queue: plans, blocks, assemblies and retention | The database; the engine |
| `publisher` | `dist/main.publisher.js` | Sends the events saved in the outbox to the message bus | The database; the message bus |
| `engine` | `python -m translation_engine` | Translates with the model of each route, in batches, within a memory budget | Nobody: it only answers |

The same image also holds `keys` (`dist/main.keys.js`), a command that creates service keys and exits.

Two terms of the table:

- The *outbox* is a table where an event is saved in the same transaction as the change it announces. The publisher sends it afterwards, so an event exists if and only if its change was saved.
- The *inbox* is a table where each order is recorded when it arrives, so that an order delivered twice is handled once.

Every entry point names its runtime in `RUNTIME_NAME` before it loads the module tree: `app.module.ts` reads that name to decide which modules to load, and the environment validator to decide which variables to require.

## Modules of the control plane

| Module | Responsibility |
|---|---|
| `auth`, `audit` | Service keys and JWTs with scopes; who did what, and every refusal |
| `requests` | Asking for, canceling and reading translations. `RequestLedger` is the only place that moves a request or a language between statuses, closes requests and publishes their ends. `ImmediateTranslationService` translates short texts at once |
| `orders` | The subscriber: validates the orders and hands them to `requests` |
| `content` | `ContentUnitsBuilder` turns any content into pieces in their language and back; `DocumentCodec` takes plain text, Markdown and HTML apart and puts them back; `BlockPlanner` cuts pieces into blocks of one source language |
| `assembly` | `ContentParts` fingerprints results and cuts them into parts; `SubtitleFormats` writes WebVTT, SubRip and text |
| `engine` | `EngineClient`, the client of `engine/v1`: every call logged, every error classified |
| `translation` | The runners of `TRANSLATION_PLAN`, `TRANSLATION_BLOCK` and `TRANSLATION_ASSEMBLY`; `EngineOutcomes` decides wait, retry or fail |
| `events`, `queue`, `worker`, `operations` | Outbox and publisher, the PostgreSQL job queue and its worker, retention, health and metrics |
| `extensions` | Extra API modules named in `EXTENSION_MODULES`; the repository ships none |

| Runtime | Modules |
|---|---|
| `api` | The API module (`auth`, `audit`, `engine`, `requests`, `operations`, rate limits), plus the extensions |
| `worker` | `events`, `queue`, `translation`, retention |
| `subscriber` | `requests` and the order consumer |
| `publisher` | The outbox relay only |

## The translation engine

The engine (`engine/`, Python) is the only part that touches models. It answers only the control plane: every route but its health needs the token.

| Part | What it does |
|---|---|
| `config` | Reads the variables of the engine once and checks them |
| `library` | The built-in models and routes: OPUS-MT, NLLB-200 600M and 1.3B, M2M100 418M and 1.2B, and the model without weights for tests |
| `catalogue` | Builds the catalogue from the library or from a routes file: the models and, for each pair, the route with the best score |
| `models` | The adapters: `opus_mt` (OPUS-MT converted to CTranslate2 int8, with the attention of decoder layer 4), `multilingual` (NLLB-200 and M2M100 already converted), `fake`; `weights` fetches weights at an exact revision once |
| `sentences`, `text` | Joins segments into sentences, cuts long texts, shares each translation back among its segments by attention or by length, and spots broken translations |
| `engine` | Translates a call: takes a slot, translates in one batch, translates again what looks broken, and refuses when it cannot produce a usable translation |
| `capacity`, `admission` | Measures the container, plans slots, threads and batch, and answers `429` when every slot is busy |
| `server` | `engine/v1`: health, capacity, routes, translate, and the counters at `/metrics` |

| Route of `engine/v1` | What |
|---|---|
| `GET /engine/v1/health` | `200` once the models are loaded, `503` before; no token |
| `GET /engine/v1/capacity` | Cores, slots, free slots, threads, batch, memory budget, model, languages and models |
| `GET /engine/v1/routes` | Every pair with its model and score, and the languages |
| `POST /engine/v1/translate` | `{source, target, kind, items}`, with `kind` `texts` or `segments`; answers one text per item, the route and the number of broken translations |
| `GET /metrics` | Counters in the text format of Prometheus |

The engine starts its HTTP server at once and loads its models in the background; its health answers `200` once they are loaded. With `convert` as argument (`python -m translation_engine convert`) it only fetches and converts the models of its catalogue, which is how the image is built with the models inside.

## The life of a request

![The statuses of a request and of each of its target languages](./architecture-request-states.svg)

![The jobs of a request between the worker, the engine and the database](./architecture-request-sequence.svg)

1. The `api` or the `subscriber` stores the request, `queued`, with one target per language, `pending`, and a `TRANSLATION_PLAN` job, in one transaction.
2. The plan asks the engine for its routes; for each target it sets aside the pieces to copy and to leave, cuts the rest into blocks of one source language and queues one `TRANSLATION_BLOCK` per block. A target without a route from the main language fails with `pair_unsupported`.
3. Each block is sent to the engine. The first one publishes `translation_started`; the last one of a language queues its `TRANSLATION_ASSEMBLY`.
4. The assembly rebuilds the content, stores the result with its fingerprint, deletes the blocks, publishes `translation_completed` in as many parts as `EVENT_MAX_BYTES` needs, and closes the request if its language was the last open one.
5. Closing a request locks its row, so that two languages ending at once close it once, and publishes `translation_request_completed`. The content of the request is deleted when it ends.

## Robustness

| Failure | What happens |
|---|---|
| Worker dies | Its jobs stay reserved until their lease expires, five minutes after the last renewal, and another worker takes them |
| Engine full | `429` with `Retry-After`: the block waits 2 to 3 seconds without spending an attempt |
| Engine failing | No answer, a timeout, a `5xx` or a refusal other than `pair_unsupported` and `translation_broken`: the attempt is spent and the job is tried again after a random wait of up to 2, 4, 8 seconds and so on, capped at 15 minutes |
| Other errors in a job | The attempt is spent and the job is tried again with the same wait |
| Attempts run out | The attempt that reaches `WORKER_MAX_ATTEMPTS` (10) ends the job `FAILED`, after waits that add up to about 8.5 minutes on average and at most about 17 minutes: it fails its language, or its request for a plan, with `engine_unavailable` if an attempt failed because of the engine and `retries_exhausted` otherwise, and raises `notification_generated` in the same transaction |
| A language cannot be translated | It fails alone; the others go on and the request still completes |
| Two languages finish at once | The row of the request is locked before it is closed, so exactly one closes it |
| Broker down | Events stay in the outbox; orders wait in the broker |
| Cancellation while working | Every runner checks the status in the same statement that changes it; late jobs are skipped |
| Several workers | Jobs are claimed with `FOR UPDATE SKIP LOCKED`, so a job is never taken by two |
