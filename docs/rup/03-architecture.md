# Architecture

## Processes

One image, four processes, plus the engine and the migration image. Each process loads
only the modules it uses and validates only the variables it reads; the subscriber does
not even know the engine exists.

```plantuml
@startuml
skinparam componentStyle rectangle
actor Requester
queue "RabbitMQ" as broker
database "PostgreSQL\ntranslation · operations · resilientmq" as db

node "api" as apiNode {
  [HTTP API v1] as api
}
node "subscriber" as subscriberNode {
  [Order consumer] as subscriber
}
node "worker" as workerNode {
  [Plan, blocks, assemblies] as worker
}
node "publisher" as publisherNode {
  [Outbox relay] as publisher
}
node "engine (no public port)" as engineNode {
  [Translation engine] as engine
}

Requester --> api : HTTPS, key or JWT
broker --> subscriber : orders
api --> db
api --> engine : immediate translation, routes, capacity
subscriber --> db : requests, through the inbox
worker --> db
worker --> engine : engine/v1, token
publisher --> db : claim outbox rows
publisher --> broker : events
@enduml
```

## Modules

| Module | Responsibility |
|---|---|
| `auth`, `audit` | Service keys and JWTs with scopes; who did what, and every refusal |
| `requests` | Asking for, canceling and reading translations; `RequestLedger` is the only place that moves a request or a language between statuses, closes requests and publishes their ends; `ImmediateTranslationService` for short texts |
| `orders` | The subscriber: validates the orders and hands them to `requests` |
| `content` | `ContentUnitsBuilder` turns any content into pieces in their language and back; `DocumentCodec` takes plain text, Markdown and HTML apart and puts them back; `BlockPlanner` cuts pieces into blocks of one source language |
| `assembly` | `ContentParts` fingerprints results and cuts them into parts; `SubtitleFormats` writes WebVTT, SubRip and text |
| `engine` | `EngineClient`, the client of `engine/v1`: every call logged, every error classified |
| `translation` | The runners of `TRANSLATION_PLAN`, `TRANSLATION_BLOCK` and `TRANSLATION_ASSEMBLY`; `EngineOutcomes` decides wait, retry or fail |
| `events`, `queue`, `worker`, `operations` | Outbox and publisher, the PostgreSQL job queue and its worker, health and metrics |

## The life of a request

```plantuml
@startuml
hide empty description
state "Request" as R {
  [*] --> queued
  queued --> planning
  planning --> translating : blocks queued
  translating --> completed : every language ended,\nat least one done
  translating --> failed : every language failed
  planning --> failed : attempts run out
}
state "Each target language" as T {
  [*] --> pending
  pending --> translating_t : plan
  pending --> failed_t : no route from\nthe main language
  translating_t --> assembling : last block done
  assembling --> done : translation_completed
  translating_t --> failed_t : text broken,\nattempts run out
}
@enduml
```

```plantuml
@startuml
participant "worker" as W
participant "engine" as E
database "PostgreSQL" as D

W -> D : claim TRANSLATION_PLAN
W -> E : GET /engine/v1/routes
W -> D : request translating; per language: copied, untranslated,\nblocks and their jobs (one transaction)
par blocks in any order, on any worker
  W -> D : claim TRANSLATION_BLOCK
  W -> E : POST /engine/v1/translate {source, target, kind, items}
  alt engine full
    E --> W : 429 Retry-After
    W -> D : wait, no attempt spent
  end
  E --> W : translations, route
  W -> D : block done, blocks_done + 1;\nthe last one queues the assembly of its language
end
W -> D : claim TRANSLATION_ASSEMBLY
W -> D : lock the request; result, language done, blocks deleted,\ntranslation_completed in parts; close the request\nif it was the last open language (one transaction)
@enduml
```

## The engine

The engine (`engine/`, Python) is the only part that touches models.

| Part | What it does |
|---|---|
| `catalogue` | Which model serves each pair, with its measured score; the best route is used |
| `models` | OPUS-MT models converted to CTranslate2 (int8), with the attention used to align words |
| `sentences`, `text` | Joins segments into sentences, translates them, shares each translation back among its segments by the alignment, and retries a translation that looks broken |
| `capacity`, `admission` | Measures the container, plans slots, threads and batch, answers `429` when full |
| `server` | `engine/v1`: health, capacity, routes, translate, metrics; a token on every route but health |

## Robustness

| Failure | What happens |
|---|---|
| Worker dies | Its jobs stay reserved until their lease expires (five minutes) and another worker takes them |
| Engine full or failing | `429`: the block waits without an attempt; `5xx` or no answer: retried with backoff |
| A language cannot be translated | It fails alone; the others go on and the request still completes |
| Two languages finish at once | The row of the request is locked before closing it, so exactly one closes it |
| Broker down | Events stay in the outbox; orders wait in the broker |
| Cancellation while working | Every runner checks the status in the same statement that changes it; late jobs are skipped |
