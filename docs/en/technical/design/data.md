---
title: Data
summary: The database of the service, its three schemas, every table, what each one keeps and for how long.
order: 20
---

# Data

The service uses one PostgreSQL database with three schemas: `translation` for the requests and their results, `operations` for the work of the service, and `resilientmq` for the messages. Only `_prisma_migrations`, the record of the migrations applied, lives in `public`. The migration image applies the migrations with Prisma before a new version starts.

## `translation`

![The tables of the translation schema and how they relate](./data-model.svg)

| Table | Keeps | Until |
|---|---|---|
| `request` | Each request: who asked (`owner`), how it arrived (`source`, `api` or `order`), its `reference` and `priority`, the main language, the kind and the content, the number of pieces and characters, the status, its history and its failure | `RETENTION_REQUEST_DAYS` after it ended. Its content is deleted as soon as it ends |
| `target` | Each target language: status, routes used, blocks in all and done, what was copied or left, failure | With its request |
| `block` | Each block being translated: its source language, the positions of its pieces, its translations and route once done, the time the engine spent | The assembly of its language, a failure of the language or a cancellation |
| `result` | The content in one language, with its fingerprint, its size, the routes used and the time the engine spent | `RESULT_RETENTION_HOURS` after it was done, or a cancellation |

Targets, blocks and results go with their request (`ON DELETE CASCADE`). The content of a request is kept as JSON; a block keeps the positions of its pieces in that content, not their text.

| Status column | Values |
|---|---|
| `request.status` | `QUEUED`, `PLANNING`, `TRANSLATING`, `COMPLETED`, `FAILED`, `CANCELED` |
| `target.status` | `PENDING`, `TRANSLATING`, `ASSEMBLING`, `DONE`, `FAILED`, `CANCELED` |
| `block.status` | `PENDING`, `DONE` |

`request.history` is a JSON list of every status the request went through, each with its moment by the clock of the database and, when there is one, its reason. Every move of status is a conditional `UPDATE` that appends to the history in the same statement.

## `operations`

| Table | Keeps | Until |
|---|---|---|
| `process_queue` | The jobs: `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` and `RETENTION_CLEANUP`, with their status, attempts, priority, when they become due, who holds them and their last error | `RETENTION_FINISHED_JOB_DAYS` once completed, skipped or canceled; `RETENTION_FAILED_JOB_DAYS` once failed |
| `webservice_log` | Every call to the engine: its operation, path, result or error and duration, never the content | `RETENTION_OUTBOUND_CALL_DAYS` |
| `audit_log` | Who asked for or canceled which translation, and every call refused for lack of a credential or of a scope | `RETENTION_AUDIT_DAYS` |
| `deleted_record` | Marks of deleted records. This service currently writes none | `RETENTION_DELETED_RECORD_DAYS` after the deletion they record (`deleted_at`) |

| Job status | Meaning |
|---|---|
| `PENDING` | Waiting to be due and claimed, also while it waits for a free slot of the engine |
| `PROCESSING` | Held by a worker under a lease |
| `RETRYING` | Failed and waiting for its next attempt |
| `COMPLETED` | Done |
| `FAILED` | Ran out of attempts |
| `SKIPPED` | Deliberately not done, for example because its request was canceled; the reason is kept |
| `CANCELED`, `MISSING_INFORMATION` | Kinds of ending of the shared queue library that the jobs of this service do not use |

## `resilientmq`

The tables of the messaging library:

| Table | Keeps | Until |
|---|---|---|
| `outbox_events` | The events written with their change, waiting to be published, then published | `RETENTION_MESSAGE_DAYS` once published |
| `inbox_events` | The orders received, so that a repeated delivery does nothing twice | `RETENTION_MESSAGE_DAYS` once handled |
| `metric_events` | The figures of the messaging library shown by `GET /v1/operations/metrics` | `RETENTION_METRIC_DAYS` |

## Retention

The worker queues one `RETENTION_CLEANUP` job per kind of record every `RETENTION_INTERVAL_MS` (one hour). Each job deletes its rows in batches of 5,000, so that no statement holds a large lock, until fewer than 5,000 remain.
