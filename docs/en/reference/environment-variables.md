---
title: Environment variables
summary: Every variable of the four processes of the control plane, of the engine, of the build of the engine image and of the Compose file, with its default, who reads it, the values it accepts and when to change it.
order: 10
---

The service is configured only through environment variables. This page lists all of them.

How to read the tables:

- **Read by** names the processes that use the variable: `api`, `worker`, `subscriber`, `publisher`, or "All" for the four. Each process validates only the groups of variables it needs, and never asks for a variable it does not use.
- **Default** is the value used when the variable is not set. An empty value counts as not set. "None" means there is no default; "required" means the process does not start without it.
- Every process checks its variables when it starts. With a missing or wrong value it stops at once and lists every problem.
- The variables of the control plane and those of the engine are separate: the engine has its own image and its own environment. The token is the only value both sides must share: `ENGINE_TOKEN_FILE` or `ENGINE_TOKEN`.

In the Compose setup the control plane reads `translation-service.env` and the engine reads `engine.env`. In Kubernetes they come from the config maps `translation-service-config` and `translation-service-engine-config` and from the secret `translation-service-env`.

## Control plane

### Service

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `SERVICE_NAME` | `translation-service` | All | Text | The name of the service. It changes no behaviour in this version |
| `SERVICE_ENVIRONMENT` | `production` | All | `development`, `test`, `production` | The kind of environment. It sets the default log level, and outside `production` the processes also read a `.env` file. The image sets `production`; leave it so in any deployment |
| `SERVICE_LOG_LEVEL` | `INFO` in production, `DEBUG` otherwise | All | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | How much each process writes to its log. Raise it to `DEBUG` to investigate a problem; `NONE` silences the log |

Each process sets `RUNTIME_NAME` by itself when it starts, to `api`, `worker`, `subscriber` or `publisher`; do not set it. The image sets `NODE_ENV=production`.

### Database

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `DATABASE_URL` | Built from the `DB_*` variables | All, and the migration | An address starting with `postgres://` or `postgresql://` | The PostgreSQL database of the service. Set it, or set the `DB_*` variables below |
| `DB_HOST` | `localhost` | All, and the migration | Host name | Host of the database, used only when `DATABASE_URL` is not set |
| `DB_PORT` | `5432` | All, and the migration | Port | Port of the database, used only when `DATABASE_URL` is not set |
| `DB_NAME` | `translation` | All, and the migration | Text | Name of the database, used only when `DATABASE_URL` is not set |
| `DB_USERNAME` | `postgres` | All, and the migration | Text | User, used only when `DATABASE_URL` is not set |
| `DB_PASSWORD` | `postgres` | All, and the migration | Text | Password, used only when `DATABASE_URL` is not set. Always change it |
| `DB_CONNECTION_LIMIT` | `10` | All, and the migration | Whole number | Connections the pool of each process opens at most, also with `DATABASE_URL`; without the variable, `connection_limit` of the address, then 10. Raise it for a worker with a high `WORKER_CONCURRENCY`. See [Queue and database performance](page:guides/queue-performance) |
| `DB_POOL_TIMEOUT` | `20` | All, and the migration | Seconds | How long a query waits for a free connection of the pool before it fails, also with `DATABASE_URL`; without the variable, `pool_timeout` of the address, then 20 |
| `DB_PGBOUNCER` | Not set | All, and the migration | `true` | Set it to `true` when `DB_HOST` is a PgBouncer in transaction mode (with `DATABASE_URL`, add `pgbouncer=true` to it). Every connection then opens without `jit=off`, which PgBouncer refuses as a startup option: turn JIT off for the role instead (`ALTER ROLE ... SET jit = off`) |
| `DB_TRANSACTION_MAX_WAIT_MS` | `30000` | All | Whole number, at least 1 | Longest wait to start a database transaction |
| `DB_TRANSACTION_TIMEOUT_MS` | `300000` | All | Whole number, at least 1 | Longest duration of a database transaction |

### API

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `PUBLIC_BASE_URL` | Required | `api` | An `http://` or `https://` address | The address clients reach the service at. It builds the `type` of every error, such as `https://translation.example.org/problems/not-found` |
| `APP_PORT` | `3000` | `api` | 1 to 65535 | Port the API listens on |
| `RATE_LIMIT_PER_MINUTE` | `600` | `api` | Whole number, at least 1 | Requests per minute allowed to one identity, over every route together, and failed authentications per minute allowed to one address. The health routes are not counted. Above it the API answers `429 rate_limited` |
| `BODY_LIMIT_BYTES` | `16777216` | `api` | Whole number, at least 1024 | Largest request body, 16 MiB by default. Raise it only for documents that do not fit |
| `TRUST_PROXY` | `false` | `api` | `true`, `false` | Read the address of the client from the headers a reverse proxy adds. Set it to `true` only when the API is behind a proxy you control; otherwise callers could forge their address |
| `CORS_ORIGINS` | Empty | `api` | Origins separated by commas | Web origins whose pages may call the API from a browser. Empty keeps that access off |
| `EXTENSION_MODULES` | Empty | `api` | Names separated by commas | Extension modules to load from `src/modules/extensions/<name>/`. The service ships none; leave it empty unless you built your own |
| `CONTRACTS_DIR` | `docs/api` | `api` | A directory | Where `openapi.yaml` and `asyncapi.yaml` are read from to serve them at `/v1/openapi.*` and `/v1/asyncapi.*`. The image carries them at the default place |

### Access

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `AUTH_KEYS_FILE` | None | `api` | Path of a file | The JSON file of service keys. At least this or `AUTH_JWT_ISSUER` must be set |
| `AUTH_KEYS_RELOAD_SECONDS` | `30` | `api` | Whole number, at least 1 | How often, at most, the keys file is checked for changes. A lower value makes a revoked key stop sooner |
| `AUTH_JWT_ISSUER` | None | `api` | Text | The issuer of the tokens accepted, compared with the `iss` claim. Setting it switches tokens on |
| `AUTH_JWT_AUDIENCE` | None | `api` | Text | The audience the tokens must name, compared with `aud`. Required with `AUTH_JWT_ISSUER` |
| `AUTH_JWT_JWKS_URL` | None | `api` | An `http://` or `https://` address | Where the issuer publishes its public keys. This or `AUTH_JWT_PUBLIC_KEY_FILE` is required with `AUTH_JWT_ISSUER` |
| `AUTH_JWT_PUBLIC_KEY_FILE` | None | `api` | Path of a file | A file with the public key of the issuer, as JWKS or PEM. Use it when the service cannot reach the issuer |
| `AUTH_JWT_ALGORITHMS` | `RS256,PS256,ES256,EdDSA` | `api` | Names separated by commas | Signature algorithms accepted. Narrow it to the one your issuer uses |
| `AUTH_JWT_SCOPE_CLAIM` | `scope` | `api` | Text | Name of the claim that carries the scopes. Change it when your issuer uses another name |

### Engine connection

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `ENGINE_URL` | `http://engine:8091` | `api`, `worker` | An `http://` or `https://` address | Where the engine is. The Kubernetes base sets `http://translation-service-engine:8091` |
| `ENGINE_TOKEN_FILE` | None | `api`, `worker` | Path of a file | File with the token shared with the engine, at least 32 characters. It wins over `ENGINE_TOKEN`. One of the two is required |
| `ENGINE_TOKEN` | None | `api`, `worker` | Text, at least 32 characters | The token itself. Prefer the file, which keeps the secret out of the environment |
| `ENGINE_TIMEOUT_MS` | `1800000` | `api`, `worker` | Whole number, at least 1000 | Longest one call to the engine may take, 30 minutes by default, from the moment it is sent to the end of its answer, whether or not data keeps arriving. A call that takes longer counts as an engine that does not answer: its job waits for it without spending an attempt |
| `ENGINE_CAPACITY_REFRESH_MS` | `60000` | `api`, `worker` | Whole number, at least 1000 | How often the slots of the engine are read again; the worker never sends it more translations at once |
| `ENGINE_UNAVAILABLE_GRACE_MS` | `300000` | `worker` | Whole number, 0 or more | While the engine cannot be used (no answer, a call past `ENGINE_TIMEOUT_MS`, 401, 403, 404, 502, 503, 504), a job waits for it without spending attempts. During this time, counted from the job's own first unanswered call, it asks again every 5 seconds; afterwards every 30 seconds. How long it waits in all is the ceiling of the worker |
| `ENGINE_URGENT_WAIT_MS` | `5000` | `api`, `worker` | 0 to 600000 | Longest an immediate translation (`POST /v1/translate`) waits for a free slot of its process before it answers `503 engine_busy` |
| `ENGINE_NOT_RESIDENT_LIMIT` | `30` | `api`, `worker` | 1 to 10000 | Answers in a row that the model of a route is not loaded (`409 model_not_resident`) after which a language fails with `model_not_resident` instead of waiting again |
| `ENGINE_BUSY_RETRY_MS` | `2000` | `api`, `worker` | Whole number, at least 100 | How long a block waits when the engine is full and does not say for how long |

### Requests and results

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `MAX_TARGETS` | `20` | `api`, `subscriber` | 1 to 200 | Most target languages in one request |
| `MAX_UNITS` | `50000` | `api`, `subscriber` | 1 to 1,000,000 | Most pieces of text in one request |
| `MAX_CHARACTERS` | `5000000` | `api`, `subscriber` | Whole number, at least 1000 | Most characters in the pieces of one request |
| `UNIT_MAX_CHARACTERS` | `20000` | `api`, `subscriber` | Whole number, at least 100 | Most characters in one piece. Keep it at most `ENGINE_MAX_ITEM_CHARS` of the engine |
| `BLOCK_UNITS` | `200` | `worker` | 1 to 5000 | Most pieces in one block. Lower it so that less is repeated after a crash and the work spreads over more slots; raise it for fewer calls to the engine. Measured with 100, 200 and 400 segments, the engine translated as many words per second with each, and a block of 200 took half the time of one of 400 with less memory; see [Efficiency of the engine](page:studies/engine-efficiency). Keep it at most `ENGINE_MAX_ITEMS` of the engine |
| `IMMEDIATE_MAX_TEXTS` | `100` | `api` | 1 to 5000 | Most texts in one call to `POST /v1/translate` |
| `IMMEDIATE_MAX_CHARACTERS` | `10000` | `api` | Whole number, at least 100 | Most characters in one call to `POST /v1/translate` |
| `RESULT_RETENTION_HOURS` | `168` | `worker` | Whole number, at least 1 | Hours a result is kept after its language is done |

### Worker

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `WORKER_CONCURRENCY` | `0` | `worker` | 0 to 256 | Blocks one worker runs at once at most. `0`: twice the slots of the engine, so that a slot never waits while a block reads or writes the database; the calls still go to the engine only as many at a time as it has slots. A bigger value is lowered to twice the slots |
| `WORKER_PLAN_CONCURRENCY` | `2` | `worker` | 1 to 64 | Plans one worker runs at once |
| `BLOCK_BROKEN_RETRIES` | `2` | `worker` | 0 to 20 | How many times a block is asked again, spending an attempt each time, when the engine answers short or with broken items it does not name (items it names are kept for review). One more such answer fails the language with `translation_broken` |
| `ENGINE_WORKER_REPLICAS` | `1` | `worker` | 1 to 1000 | How many worker replicas run. Each worker sends the engine at most its slots divided by this, rounded down (at least one), so that the workers together never send more blocks than the engine has slots; a worker still runs twice that many blocks at once. Keep the slots of the engine a multiple of it: with 2 slots and 3 replicas, one call too many is refused, and with 4 slots and 3 replicas one slot stays idle, and the worker says so in its log. The API is not counted: its calls are urgent, and the engine gives them its next free slot ahead of every block |
| `WORKER_BLOCKS_PER_REQUEST` | `0` | `worker` | 0 to 10000 | Most blocks of one request running at once across the workers. `0`: the fair share, `ceil(slots / requests with blocks)` calls in the engine per request, twice that many blocks; see [Blocks and capacity](page:concepts/blocks-and-capacity) |
| `WORKER_MAX_ATTEMPTS` | `10` | `worker` | 1 to 50 | Attempts of a job before it fails its language or request. Every failed attempt counts, failures of the engine included; a full engine costs none. With 10, the waits between attempts add up to about 8.5 minutes on average and at most about 17 minutes, which covers a restart or an update of the engine. Raise it only if your engine takes longer to come back, for example on a first start that has to fetch its weights. See [How it works](page:concepts/how-it-works) |
| `WORKER_POLL_MIN_MS` | `500` | `worker` | Whole number, at least 50 | Shortest wait between two looks at the queue |
| `WORKER_POLL_MAX_MS` | `5000` | `worker` | Whole number, at least 100 | Longest wait between two looks at the queue when it is empty. The reservation of a job lasts ten times this value, and at least five minutes |

### Retention

All are read by `worker`. Each is a whole number, at least 1, except `RETENTION_INTERVAL_MS`, at least 1000.

| Variable | Default | What it does |
|---|---|---|
| `RETENTION_INTERVAL_MS` | `3600000` | How often the cleaning jobs are queued, one hour by default |
| `RETENTION_REQUEST_DAYS` | `30` | Days a finished request is kept, with its languages and history |
| `RETENTION_FINISHED_JOB_DAYS` | `7` | Days a job that completed, was skipped or canceled is kept in the queue table |
| `RETENTION_FAILED_JOB_DAYS` | `30` | Days a failed job is kept, to investigate it |
| `RETENTION_ENGINE_CALL_DAYS` | `30` | Days the log of a call to the engine is kept after it last changed |
| `RETENTION_AUDIT_DAYS` | `365` | Days the audit log is kept |
| `RETENTION_MESSAGE_DAYS` | `7` | Days an event already published, an order to another service given up on, or an order already handled, is kept |
| `RETENTION_METRIC_DAYS` | `30` | Days the metrics of the messaging library are kept |

### Events

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `EVENTS_ENABLED` | `true` | `api`, `worker`, `subscriber` | `true`, `false` | Write events to the outbox. Set it to `false` when nobody consumes events and no publisher runs, so that the outbox does not grow |
| `EVENT_NAMESPACE` | `translation` | All | Lower-case letters, digits, dots, dashes and underscores | Prefix of the routing keys of orders and events |
| `EVENT_MAX_BYTES` | `1048576` | `api`, `worker`, `subscriber` | Whole number, at least 4096 | Largest event, measured as JSON. A larger content is published in ordered parts. Lower it if your broker limits messages below 1 MiB |

### Message bus

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `RABBITMQ_URL` | Required | `publisher`, `subscriber` | An address starting with `amqp://` or `amqps://` | The broker, with user, password and virtual host. Use `amqps`: the connection is then encrypted with TLS and the certificate of the broker is checked |
| `NODE_EXTRA_CA_CERTS` | None | `publisher`, `subscriber` | Path of a PEM file | A variable of Node.js itself, read when the process starts: extra certificate authorities to trust. Set it when the certificate of the broker is issued by a private certificate authority, so that an `amqps://` connection can check it |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | Same characters as `EVENT_NAMESPACE` | The topic exchange of orders and events |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | Whole number, at least 100 | How often the publisher reads the outbox. Lower it for events that arrive sooner |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | 1 to 10000 | Events sent per reading of the outbox |
| `OUTBOX_ORDER_RETRY_MS` | `60000` | `publisher` | 1000 or more | Wait before an order is sent again when its receiver has no queue yet. A fact of the service that nobody listens to is not sent again: it counts as published |
| `OUTBOX_ORDER_MAX_AGE_MS` | `86400000` | `publisher` | 60000 or more | How long an order to another service is tried, from when it was recorded, while no queue takes it. Then it is set aside (`ABANDONED`) and `notification_generated` (`order_undeliverable`) is published |
| `RESILIENTMQ_METRICS_ENABLED` | `true` | `publisher`, `subscriber` | `true`, `false` | Keep the figures of the messaging library that `GET /v1/operations/metrics` shows |
| `ORDER_QUEUE` | `translation.orders` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue the orders are read from |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue where an order waits `ORDER_RETRY_DELAY_MS` before it is tried again |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue of the orders that ran out of attempts. It can be one queue shared with other services |
| `ORDER_PREFETCH` | `16` | `subscriber` | 1 to 1000 | Orders taken from the broker at once |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | 1 to 100 | Attempts to store an order before it goes to the queue `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Whole number, at least 100 | Wait before an order is tried again |

### Message security

Every part is optional and off by default, and each one is turned on by itself. `api`, `worker` and `subscriber` sign what they write to the outbox, and `subscriber` also checks the orders it takes. `publisher` only sends messages that are already signed, so it reads none of these variables. Every file named is read once, when the process starts: a file that is missing or holds a key of the wrong kind stops the process at once. See [Security](page:concepts/security) for what each part protects against.

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | None | `api`, `worker`, `subscriber` | Path of a file with an Ed25519 private key in PEM | Signs every message the service writes to its outbox. The fingerprint of the key travels in the header `x-signature-key` and the signature in `x-signature`. Empty, the messages go unsigned. Give the same file to the three processes |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify`, `require` | How the signature of every order taken is checked. `off` does not look at it. `verify` rejects an order signed by an unknown key, by a key that may not sign its type, or with a signature that does not hold, and takes unsigned orders. `require` also rejects unsigned orders. Any value but `off` needs `EVENT_TRUSTED_KEYS_FILE` |
| `EVENT_TRUSTED_KEYS_FILE` | None | `api`, `worker`, `subscriber` | Path of a JSON file `{"keys":[{"name","public_key","types"}]}` | The Ed25519 public keys whose signatures the service trusts, each with a name for the log and, in `types`, the message types it may sign: an exact type such as `translation.translate_content`, or a prefix ending in `*` such as `translation.*`. An empty or missing `types` lets the key sign any type |
| `EVENT_RECIPIENT_KEYS_FILE` | None | `api`, `worker`, `subscriber` | Path of a JSON file `{"keys":[{"namespace","public_key"}]}` | The X25519 public key of each receiver, by its namespace. A sensitive field sent to a receiver listed here is sealed for it; otherwise it travels in clear, protected only by TLS. Only the first entry of a namespace is used. The events of this service carry no sensitive field, so in this version the file changes none of them |
| `EVENT_ENCRYPTION_KEY_FILE` | None | `api`, `worker`, `subscriber` | Path of a file with one or more X25519 private keys in PEM | The keys that open fields sealed for this service. The orders of this service carry no field that needs sealing, but a field that comes sealed anyway is opened with these keys; one that none of them opens rejects the order |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `require` | `require` rejects an order whose fields the service expects sealed came in clear. This service expects none, so in this version `require` changes nothing. `require` needs `EVENT_ENCRYPTION_KEY_FILE` |

`node dist/main.keys.js --event-keys --namespace translation` creates both private keys and prints the entries other services add to their files. [Events and orders](page:guides/events-and-orders) shows the whole procedure.

## Engine

All the variables of this part are read by the engine only.

### Connection and access

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_PORT` | `8091` | Whole number, at least 1 | Port the engine listens on |
| `ENGINE_TOKEN_FILE` | None | Path of a file | File with the token shared with the control plane, at least 32 characters. It wins over `ENGINE_TOKEN`. One of the two is required |
| `ENGINE_TOKEN` | None | Text, at least 32 characters | The token itself |

### Models and routes

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_MODEL` | `opus-mt`; the image sets the value it was built with | `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m`, `m2m100-1.2b`, `fake` | The built-in choice of model. `fake` runs a model without weights, for tests, and wins even over a routes file. Leave the value the image was built with; see [Choose a model](page:guides/choose-a-model) |
| `ENGINE_LANGUAGES` | `en,es,fr,it,pt`; the image sets the value it was built with | Codes separated by commas, at least two | The languages a many-to-many model translates between. Ignored by `opus-mt` and with a routes file |
| `ROUTES_FILE` | Empty | Path of a JSON file | A catalogue of your own models and routes, which replaces the built-in choice. See [Add your own models and routes](page:guides/add-your-own-models-and-routes) |
| `MODEL_DIR` | `/models` in the image; `./models` when the engine runs outside it | Path of a folder | Where the weights are kept, one folder per model |

### Capacity

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_MEMORY_SHARE` | `0.8` | Decimal number between 0 and 1 | Part of the memory of the container the engine plans for. Lower it if the container runs out of memory. The example overlay of Kubernetes sets `0.75` |
| `ENGINE_SLOTS` | `0` | Whole number; `0` means planned | Blocks the engine translates at once. Planned as the cores divided by 4, fewer when the memory leaves a slot less than 256 tokens per batch (on 8 cores and 3.5 GiB, 2). Set it only after measuring, and keep it a multiple of `ENGINE_WORKER_REPLICAS` |
| `ENGINE_THREADS_PER_SLOT` | `0` | Whole number; `0` means planned | Threads of each slot. Planned as the cores divided by the slots, at most 8 (on 8 cores, 4; with `ENGINE_SLOTS=4`, 2). A value set by hand above that share is cut to it, and the log says so, so that slots × threads never pass the cores |
| `ENGINE_BATCH_TOKENS` | `0` | Whole number; `0` means planned | Tokens per batch, for every model. Planned as the memory left after the weights shared among the slots, at most the batch of each model: 2048 for OPUS-MT, 1024 for NLLB-200 600M and M2M100 418M, 512 for the two larger ones (on 8 cores and 3.5 GiB with OPUS-MT, 2048; with `ENGINE_SLOTS=4`, 1280). A value set by hand is used as it is; when the slots with it need more than the memory budget, the log says so |
| `ENGINE_MAX_ITEMS` | `5000` | Whole number, at least 1 | Most texts or segments in one call. Keep it at least `BLOCK_UNITS` and `IMMEDIATE_MAX_TEXTS` of the control plane |
| `ENGINE_MAX_ITEM_CHARS` | `20000` | Whole number, at least 100 | Most characters in one text or segment. Keep it at least `UNIT_MAX_CHARACTERS` of the control plane |
| `ENGINE_URGENT_WAIT_SECONDS` | `30` | Whole number, at least 0 | Longest an urgent call (`X-Engine-Priority: urgent`, an immediate translation of the API) waits in the engine for its next free slot before it is refused with `429`; while one waits, no other call takes a slot that frees |
| `OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `RAYON_NUM_THREADS`, `TOKENIZERS_PARALLELISM` | `1` (`false` for `TOKENIZERS_PARALLELISM`), set by the engine when the variable is not set | As each library takes it | The libraries the plan gives no threads to run on one thread; the models get theirs from the plan |

The planned values come from the measurements of [Efficiency of the engine](page:studies/engine-efficiency). On 8 cores and 3.5 GiB with OPUS-MT the engine plans 2 slots of 4 threads with batches of 2048 tokens; see [Deployment and sizing](page:guides/deployment-and-sizing).

The engine also bounds the arenas of the memory allocator of the C library to 2 (`MALLOC_ARENA_MAX`) and stops Intel MKL from keeping the buffers its threads free (`MKL_DISABLE_FAST_MM=1`) when it starts, which cut its peak of memory by 30 to 40 % at the same speed. A value of either variable set in the environment is kept.

The image also sets `PYTHONDONTWRITEBYTECODE=1` and `PYTHONUNBUFFERED=1`; leave them.

## Build of the engine image

These are build arguments of `engine/Dockerfile`, given with `--build-arg`. They decide which models are put inside the image.

| Argument | Default | What it does |
|---|---|---|
| `ENGINE_MODEL` | Empty, which means `opus-mt` | The built-in choice whose models go inside the image. The image keeps it as its `ENGINE_MODEL` |
| `ENGINE_LANGUAGES` | Empty, which means `en,es,fr,it,pt` | The languages of a many-to-many model. The image keeps it as its `ENGINE_LANGUAGES` |
| `ROUTES_FILE` | Empty | A routes file whose models go inside the image, as a path inside the build, such as `translation_engine/routes.json`. Set `ROUTES_FILE` in the environment of the engine too |

## Docker Compose file

These are read by Docker Compose itself, from the shell or from a `.env` file next to `docker-compose.yaml`. They are not variables of the processes.

| Variable | Default | What it does |
|---|---|---|
| `POSTGRES_PASSWORD` | Required | Password of the PostgreSQL container. It must match the password in `DATABASE_URL` |
| `RABBITMQ_PASSWORD` | `change-me` | Password of the RabbitMQ container. It must match the password in `RABBITMQ_URL` |
| `TRANSLATION_PORT` | `3000` | Port of the machine where the API listens |
| `TRANSLATION_ENGINE_MEMORY` | `8g` | Memory limit of the engine container, from which the engine plans its slots |
| `TRANSLATION_ENGINE_MODEL` | Empty, which means `opus-mt` | Passed to the build of the engine image as `ENGINE_MODEL`, by `docker compose build engine` |
| `TRANSLATION_ENGINE_LANGUAGES` | Empty, which means `en,es,fr,it,pt` | Passed to the build of the engine image as `ENGINE_LANGUAGES` |
| `TRANSLATION_IMAGE` | `ghcr.io/didactika/translation-service:1.0.0` | Image of the four processes |
| `TRANSLATION_MIGRATE_IMAGE` | `ghcr.io/didactika/translation-service:1.0.0-migrate` | Image that applies the database migrations |
| `TRANSLATION_ENGINE_IMAGE` | `ghcr.io/didactika/translation-service-engine:1.0.0` | Image of the engine. Give it another name when you build the engine with another model |
| `TRANSLATION_ENV_FILE` | `./translation-service.env` | File with the variables of the control plane |
| `TRANSLATION_ENGINE_ENV_FILE` | `./engine.env` | File with the variables of the engine |

The Compose file also sets `ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token` for the engine, and mounts the folder `secrets` read-only at `/run/secrets/translation-service` in every container.

## Kubernetes

| Source | Variables |
|---|---|
| Config map `translation-service-config` of the base | `SERVICE_ENVIRONMENT=production`, `APP_PORT=3000`, `AUTH_KEYS_FILE=/run/secrets/translation-service/keys.json`, `ENGINE_URL=http://translation-service-engine:8091`, `ENGINE_TOKEN_FILE=/run/secrets/translation-service-engine/token`, `EVENT_NAMESPACE=translation`, `EVENT_EXCHANGE=events`, `ORDER_QUEUE=translation.orders` |
| The same config map, in the example overlay | `PUBLIC_BASE_URL`, `EVENTS_ENABLED=true`, `TRUST_PROXY=true`, `WORKER_CONCURRENCY=1`, matching the single slot the engine plans with its limit of 4 cores and the default model |
| Secret `translation-service-env` | `DATABASE_URL`, `RABBITMQ_URL` |
| Config map `translation-service-engine-config` | `ENGINE_MEMORY_SHARE=0.8` in the base, `0.75` in the example overlay |
| The deployment of the engine | `ENGINE_TOKEN_FILE=/run/secrets/translation-service-engine/token` |

## The smallest configuration

For the API and a worker, without events:

```bash
DATABASE_URL=postgresql://translation:change-me@postgres:5432/translation
PUBLIC_BASE_URL=https://translation.example.org
AUTH_KEYS_FILE=/run/secrets/translation-service/keys.json
ENGINE_URL=http://engine:8091
ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token
EVENTS_ENABLED=false
```

For the engine:

```bash
ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token
```
