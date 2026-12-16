---
title: Operations
summary: How to tell that the service is healthy, the metrics of the service and of the engine, the queue, the logs, what is deleted and when, what to watch and which alerts to raise.
order: 120
---

This guide is for whoever runs the service day to day. It lists what the service tells about itself and what to do with it.

## Health

| Route | Process | Answers |
|---|---|---|
| `GET /health/live` | `api` | `200 {"status":"ok"}` while the process runs |
| `GET /health/ready` | `api` | `200` when the database answers; `503` with `"database": "unavailable"` when it does not |
| `GET /engine/v1/health` | Engine, inside the network only | `200 {"status":"ok"}` once its models are loaded; `503 {"status":"loading"}` before |

None of them needs a credential. The API is ready even when the engine is not: its readiness checks only the database. The worker, the subscriber and the publisher have no HTTP route; watch them through the queue, the metrics and their logs.

## What the engine can do now

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/engine
```

It needs `operations:read` and answers with the plan of the engine: `cores`, `slots`, `slots_free`, `threads_per_slot`, `batch_size` (in tokens), `memory_budget_bytes`, `model`, `languages` and `models`. `503 engine_unavailable` means the API cannot reach the engine. See [Blocks and capacity](page:concepts/blocks-and-capacity).

## The queue

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/queue
```

```json
{
  "types": [
    { "type": "TRANSLATION_BLOCK", "pending": 24, "processing": 4, "retrying": 0, "failed": 0, "oldest_pending_seconds": 12 },
    { "type": "TRANSLATION_PLAN", "pending": 0, "processing": 1, "retrying": 0, "failed": 0, "oldest_pending_seconds": 0 }
  ]
}
```

| Field | Meaning |
|---|---|
| `type` | `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` or `RETENTION_CLEANUP` |
| `pending` | Jobs waiting, including blocks waiting for a free slot of the engine |
| `processing` | Jobs a worker holds now |
| `retrying` | Jobs that failed and wait to be tried again |
| `failed` | Jobs that ran out of attempts, kept `RETENTION_FAILED_JOB_DAYS` |
| `oldest_pending_seconds` | How long ago the oldest pending job became due |

## Metrics

```bash
curl -H "authorization: Bearer svk_admin.…" https://translation.example.org/v1/operations/metrics
```

```json
{
  "messaging": { "window_seconds": 3600, "published": 210, "consumed": 60, "retried": 0, "dead_lettered": 0, "reconnections": 0 },
  "queue": { "pending": 24, "processing": 5, "failed": 0 },
  "engine_calls": [{ "operation": "translate", "total": 180, "retrying": 1, "failed": 1, "average_ms": 940 }]
}
```

The figures cover the last hour. `messaging` counts what the subscriber and the publisher did on the bus, when `RESILIENTMQ_METRICS_ENABLED` is on; `queue` adds up the queue; `engine_calls` counts the calls to the engine per `operation` (`translate`, `routes`, `capacity`), those that failed and their average time. With the header `Accept: text/plain` the same figures come in the text format of Prometheus:

| Metric | Meaning |
|---|---|
| `service_messages_published_last_hour`, `service_messages_consumed_last_hour`, `service_messages_retried_last_hour`, `service_messages_dead_lettered_last_hour`, `service_messages_reconnections_last_hour` | The figures of `messaging` |
| `service_queue_pending`, `service_queue_processing`, `service_queue_failed` | The figures of `queue` |
| `service_engine_calls_last_hour{operation="…"}` | Calls to the engine |
| `service_engine_calls_failed_last_hour{operation="…"}` | Calls to the engine that failed, including the refusals of a full engine |
| `service_engine_call_average_ms{operation="…"}` | Their average time, in milliseconds |

### The metrics of the engine

The engine has its own counters, in the text format of Prometheus, at `GET /metrics` of the engine (port 8091). The route is reachable only inside the network and needs the token of the engine. They count since the engine started:

| Metric | Meaning |
|---|---|
| `translation_engine_requests_total` | Calls translated |
| `translation_engine_items_total` | Texts and segments translated |
| `translation_engine_characters_total` | Characters translated |
| `translation_engine_retranslated_total` | Pieces translated a second time because the first translation looked broken |
| `translation_engine_broken_total` | Translations that stayed broken |
| `translation_engine_refused_full_total` | Calls refused with `429` because every slot was busy |
| `translation_engine_compute_seconds_total` | Seconds spent translating |
| `translation_engine_slots`, `translation_engine_slots_free` | Slots, and slots free now |

## Logs

Every process writes to its standard output. `SERVICE_LOG_LEVEL` sets how much (`INFO` in production by default).

| Process | What it writes |
|---|---|
| `worker` | One line per job that ends, such as `TRANSLATION_BLOCK #812 — succeeded in 3.4s · 4 running · 20 left`; one line with the error for each job that fails or is tried again; a warning when it takes back jobs whose lease expired |
| `api` | Every error `500`, with its cause; changes of the keys file |
| `subscriber` | Each order ignored because it does not follow its schema, with the reason |
| Engine | At start, the cores, memory, slots and threads it planned and the largest batch of its models in tokens, such as `[engine] 8 cores, 8.0 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1`; the port it listens on; and the number of models and routes once they are loaded. It does not log each call; its counters say what happened |

## What is kept and for how long

The worker queues a cleaning job for each kind of record every `RETENTION_INTERVAL_MS` (one hour), and deletes in batches of 5,000 rows.

| Record | Deleted | Variable | Default |
|---|---|---|---|
| Results | Past their `expires_at` | `RESULT_RETENTION_HOURS` | 168 hours |
| Finished requests, with their languages | After they ended | `RETENTION_REQUEST_DAYS` | 30 days |
| Jobs that completed, were skipped or canceled | After their last change | `RETENTION_FINISHED_JOB_DAYS` | 7 days |
| Jobs that failed | After their last change | `RETENTION_FAILED_JOB_DAYS` | 30 days |
| Log of the calls to the engine | After the call | `RETENTION_ENGINE_CALL_DAYS` | 30 days |
| Audit log | After the entry | `RETENTION_AUDIT_DAYS` | 365 days |
| Events already published and orders already handled | After they were written | `RETENTION_MESSAGE_DAYS` | 7 days |
| Metrics of the messaging library | After they were written | `RETENTION_METRIC_DAYS` | 30 days |

The content of a request is not on this list: it is deleted when the request ends.

## What to watch

| Watch | Healthy | Look closer when |
|---|---|---|
| `notification_generated` events | None | Any arrives: a job ran out of attempts |
| `retrying` blocks in the queue | Zero or few | They grow: the engine fails, or answers short or broken. Each such call spends an attempt, and a block that spends all of them fails its language |
| Requests with `waiting_for: engine_unavailable` | None | Any stays: the engine does not answer, hangs past `ENGINE_TIMEOUT_MS` or refuses the token. Its blocks wait without spending attempts, up to the ceiling of the worker |
| `oldest_pending_seconds` of `TRANSLATION_BLOCK` | Seconds to a few minutes | It keeps growing: the engine cannot keep up. Add cores to the engine, or check `WORKER_CONCURRENCY` against its slots |
| `failed` of `engine_calls` | A small share of `total` | Most calls fail: the engine is full most of the time, or does not answer |
| `translation_engine_refused_full_total` | Grows slowly | Grows as fast as the calls: the workers ask for many more blocks than there are slots |
| `translation_engine_broken_total` | Close to zero | It grows: some pieces do not translate. They are left empty and listed in the `review` of their language; a language fails with `translation_broken` only when every text of a call is broken |
| `/health/ready` of the API | `200` | `503`: the database does not answer |
| `dead_lettered` of `messaging` | Zero | Above zero: orders could not be stored after `ORDER_MAX_ATTEMPTS`; they are in `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) |

### Alerts

- Send every `notification_generated` to whoever runs the service. Its `details` name the job, the request, the language, the block, the reason and the attempts.
- Alert when the API is not ready for more than a few minutes.
- Alert when `retrying` blocks stay above zero for several minutes: the engine is failing. With the default 10 attempts, the waits between the attempts of a block (up to 2, 4, 8 … 512 seconds) add up to about 8.5 minutes on average and at most about 17 minutes before its language fails with `engine_unavailable`.
- Alert when requests stay with `waiting_for: engine_unavailable` for several minutes: the engine cannot be used, and nothing moves until it can.
- A `notification_generated` of kind `order_undeliverable` means an order to another service was set aside after `OUTBOX_ORDER_MAX_AGE_MS` without a queue to take it; it stays in the outbox as `ABANDONED` until `RETENTION_MESSAGE_DAYS`.
- Alert when the queue `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) of RabbitMQ is not empty.

## Audit

Every request asked for and every cancellation through the API is written to the audit log with the identity, the action and the request; so is every call refused for lack of a credential or of a scope. The log is kept `RETENTION_AUDIT_DAYS` (365 days).
