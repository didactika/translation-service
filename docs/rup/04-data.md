# Data

One PostgreSQL database, three schemas. Only `_prisma_migrations` lives in `public`.

## `translation`

```plantuml
@startuml
hide circle
entity request {
  * uuid : uuid
  --
  reference, priority, source, owner
  source_language
  kind : texts | segments | document
  content : jsonb
  unit_count, characters
  status, history, failure
  started_at, finished_at, created_at
}
entity target {
  * request_uuid : uuid
  * language
  --
  status
  routes : jsonb
  blocks_total, blocks_done
  copied, untranslated
  failure, finished_at
}
entity block {
  * request_uuid : uuid
  * language
  * index
  --
  source
  units : jsonb
  status
  translations, route : jsonb
  compute_ms, done_at
}
entity result {
  * request_uuid : uuid
  * language
  --
  content : jsonb
  item_count, sha256, bytes
  routes : jsonb
  compute_ms, expires_at
}
request ||--o{ target
request ||--o{ block
request ||--o{ result
@enduml
```

| Table | Keeps | Until |
|---|---|---|
| `request` | Each request: who asked, its `reference`, the main language, the kind and the content (forgotten once the request ends), status and history, failure | `RETENTION_REQUEST_DAYS` after it ended |
| `target` | Each target language: status, routes used, blocks, what was copied or left, failure | With its request |
| `block` | Each block being translated: its pieces, source language, translations once done | The assembly of its language, a failure or a cancellation |
| `result` | The content in one language, with its fingerprint | `RESULT_RETENTION_HOURS` after it was done, or a cancellation |

Targets, blocks and results go with their request (`ON DELETE CASCADE`).

## `operations` and `resilientmq`

The job queue, the calls to the engine, the audit, the marks of deleted records, the inbox
of orders, the outbox of events and the metrics of the messaging library, each kept as long
as its `RETENTION_*` variable says.
