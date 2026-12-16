# translation-service

Translation of loose texts, timed segments and whole documents, by the best route the
machine has for each pair of languages, keeping the times of segments and the format of
documents.

A request gives the content, its main language and the languages to translate into. The
service takes the content apart into pieces of text, each in its own language, sends them
to its translation engine in blocks of one source language, and puts the translations back
into a content of the same kind: the same segments with their times, the same texts, or
the same document in plain text, Markdown or HTML. Short texts can also be translated at
once, like an online translator.

| What | How |
|---|---|
| Asking | `POST /v1/translations` or the order `translate_content` on the bus, with the same body; `POST /v1/translate` for short texts at once. A repeated `request.uuid` creates no new work |
| Content | `texts`, `segments` with their times, or a `document` (`plain`, `markdown`, `html`) whose markup, code and links are kept |
| Languages | Each piece is translated from its own language by the best route of the engine; what is already in the target language is copied; a secondary language without route is left as it is |
| Speed | Blocks run in parallel on any number of workers; the engine admits work by memory and slots and answers `429` when full, which costs a job no attempt |
| Not falling over | Every step is a job on a PostgreSQL queue that survives restarts; a language that fails does not hold back the others |
| Results | JSON for everything, WebVTT, SubRip and text for segments, the document in its own format; `translation_completed` carries the whole content of each language, in ordered parts when it does not fit in one event |
| Security | Service keys or JWTs with scopes, each requester sees only its own requests, the engine has no public port and asks for a token, the content is forgotten once the request ends |

Version **1.0.0**. Licence: [Apache-2.0](LICENSE).

## Contents

- [How it works](#how-it-works)
- [Quick start with Docker Compose](#quick-start-with-docker-compose)
- [Kubernetes](#kubernetes)
- [Configuration](#configuration)
- [Access: keys and tokens](#access-keys-and-tokens)
- [Orders and events](#orders-and-events)
- [The translation engine](#the-translation-engine)
- [Development](#development)
- [Documentation](#documentation)

## How it works

```text
requester ──POST /v1/translations or order translate_content──► api / subscriber ──► request + TRANSLATION_PLAN
worker ──TRANSLATION_PLAN──► engine: routes; pieces copied, left or cut into blocks per target language
worker ──TRANSLATION_BLOCK (in parallel)──► engine: translate the block             ──► translation_started
worker ──TRANSLATION_ASSEMBLY (per language)──► content rebuilt, fingerprint, result ──► translation_completed
       the last language to end closes the request                                  ──► translation_request_completed
```

A request goes through `queued`, `planning`, `translating` and ends `completed` (at least
one language done), `failed` or `canceled`; each target language goes through `pending`,
`translating`, `assembling` and ends `done`, `failed` or `canceled`.
`GET /v1/translations/{uuid}` shows both, with the history of the request.

It runs as four processes of one image, plus the engine:

| Process | Entry point | What it does |
|---|---|---|
| `api` | `dist/main.api.js` | The HTTP API v1 and the immediate translation. Stateless; run as many as you need |
| `worker` | `dist/main.worker.js` | Plans, blocks, assemblies and retention. Several can run together |
| `subscriber` | `dist/main.subscriber.js` | Takes the orders from the bus. Not needed when everything is asked through the API |
| `publisher` | `dist/main.publisher.js` | Sends the events of the outbox to RabbitMQ. Not needed with `EVENTS_ENABLED=false` |
| engine | `engine/` (own image) | Translates with the model of each route, in batches, within a memory budget |

Plus a migration image (`<version>-migrate`) that applies the database migrations.

## Quick start with Docker Compose

```bash
cd etc/compose
cp translation-service.env.example translation-service.env
cp engine.env.example engine.env
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes translations:read,translations:write,operations:read
# paste the printed entry into secrets/keys.json as {"keys": [ ... ]} and keep the key
POSTGRES_PASSWORD=change-me docker compose up -d
```

Then, with the key printed above:

```bash
curl -H "authorization: Bearer svk_admin.…" -H "content-type: application/json" \
  -d '{"source_language":"es","target_language":"en","texts":["Guardar","Cancelar"]}' \
  http://localhost:3000/v1/translate
curl -H "authorization: Bearer svk_admin.…" -H "content-type: application/json" \
  -d '{"source_language":"es","target_languages":["en","fr"],"content":{"type":"document","format":"markdown","text":"# Hola\n\nBienvenidos."}}' \
  http://localhost:3000/v1/translations
```

The engine image carries the models of its catalogue, converted when the image is built,
so it never downloads anything while it works. Add `--profile events` to start RabbitMQ,
the subscriber and the publisher.

## Kubernetes

`etc/kubernetes/base` holds the deployments of the four processes and the engine, the
migration job, the engine service, a pod disruption budget and network policies: only the
API takes traffic, only the API and the workers reach the engine, and nothing reaches the
worker, subscriber or publisher. Every container runs with a read-only root file system,
no capabilities and a non-root user. `etc/kubernetes/overlays/example` shows an overlay with
the three secrets the base expects: `translation-service-env` (`DATABASE_URL`,
`RABBITMQ_URL`), `translation-service-keys` (`keys.json`) and `translation-service-engine`
(`token`).

```bash
kubectl apply -k etc/kubernetes/overlays/example
```

Run the migration job before rolling out a new version. Give the engine the cores and
memory it should use: it measures its container and plans its slots from them.

## Configuration

Every variable is validated at start-up, per process: a process fails at once, listing
every problem, and never asks for what it does not use. `.env.example` lists them all.

| Variable | Default | What |
|---|---|---|
| `DATABASE_URL` | | PostgreSQL. Or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` |
| `PUBLIC_BASE_URL` | | Address clients reach the service at |
| `APP_PORT` | `3000` | Port of the API |
| `RATE_LIMIT_PER_MINUTE` | `600` | Requests per identity |
| `AUTH_KEYS_FILE` | | File of service keys; read again when it changes |
| `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE`, `AUTH_JWT_JWKS_URL` or `AUTH_JWT_PUBLIC_KEY_FILE` | | Trusted issuer of tokens |
| `ENGINE_URL` | `http://engine:8091` | Where the engine is |
| `ENGINE_TOKEN_FILE` or `ENGINE_TOKEN` | | The token shared with the engine, at least 32 characters |
| `ENGINE_TIMEOUT_MS`, `ENGINE_BUSY_RETRY_MS` | 30 minutes, `2000` | Longest a call may take, from sending it to the end of its answer; wait when the engine is full and does not say how long |
| `ENGINE_URGENT_WAIT_MS` | `5000` | Longest `POST /v1/translate` waits for a slot before `503 engine_busy` |
| `ENGINE_NOT_RESIDENT_LIMIT` | `30` | Answers in a row that a model is not loaded before its language fails |
| `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` | `50000`, `5000000`, `20000` | Largest request: pieces of text, characters, characters of one piece |
| `MAX_TARGETS` | `20` | Most target languages in one request |
| `BLOCK_UNITS` | `200` | Pieces of text in a block sent to the engine at once |
| `IMMEDIATE_MAX_TEXTS`, `IMMEDIATE_MAX_CHARACTERS` | `100`, `10000` | Largest call to `POST /v1/translate` |
| `RESULT_RETENTION_HOURS` | `168` | How long a result is kept |
| `WORKER_CONCURRENCY`, `WORKER_PLAN_CONCURRENCY` | `0`, `2` | Blocks and plans at once per worker; `0` runs twice the slots of the engine, read from it, so that a slot never waits for the database |
| `ENGINE_CAPACITY_REFRESH_MS`, `ENGINE_UNAVAILABLE_GRACE_MS` | `60000`, `300000` | How often the slots of the engine are read again; how long, from its own first unanswered call, a job asks every 5 seconds for an engine that does not answer (then every 30 seconds; no attempt is spent) |
| `BLOCK_BROKEN_RETRIES` | `2` | Times a block is asked again after a short answer, or one with broken items the engine does not name, before its language fails |
| `ENGINE_WORKER_REPLICAS` | `1` | Worker replicas; each worker sends at most the slots of the engine divided by this, rounded down, so keep the slots a multiple of it. The API is not counted: its calls are urgent |
| `WORKER_BLOCKS_PER_REQUEST` | `0` | Blocks of one request at once; `0` shares the slots of the engine fairly between the requests with blocks |
| `WORKER_MAX_ATTEMPTS` | `10` | Attempts of a job before it fails its language or request |
| `RETENTION_*` | | How long each kind of record is kept; `RETENTION_REQUEST_DAYS` for finished requests |
| `EVENTS_ENABLED` | `true` | Write events to the outbox |
| `EVENT_NAMESPACE` | `translation` | Prefix of the routing keys of orders and events |
| `EVENT_MAX_BYTES` | 1 MiB | Largest event; a larger content goes in ordered parts |
| `RABBITMQ_URL`, `EVENT_EXCHANGE` | `events` | Broker and topic exchange |
| `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_TRUSTED_KEYS_FILE` | none, `off`, none | Sign the messages of the service and check those it takes ([Securing the messages](#securing-the-messages)) |
| `EVENT_ENCRYPTION_KEY_FILE`, `EVENT_ENCRYPTION_CHECK`, `EVENT_RECIPIENT_KEYS_FILE` | none, `off`, none | Open the fields sealed for this service, and seal sensitive fields for their receivers |
| `ORDER_QUEUE` | `translation.orders` | Queue of the subscriber |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | Queue where an order waits before it is tried again |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | Queue of the orders that ran out of attempts; it can be shared with other services |
| `ORDER_PREFETCH`, `ORDER_MAX_ATTEMPTS`, `ORDER_RETRY_DELAY_MS` | `16`, `5`, `10000` | How the subscriber reads and retries |

The engine reads its own variables; see [The translation engine](#the-translation-engine).

## Access: keys and tokens

Every route needs `Authorization: Bearer <credential>` except the health routes.

A **service key** is created with `node dist/main.keys.js --id <id> --scopes <scopes>
[--expires <date>]`. It prints the key once and the entry for `AUTH_KEYS_FILE`, which
holds only its Argon2id fingerprint. Editing the file adds, rotates or revokes keys
without a restart. A **token** is a JWT of the issuer you configure, with the scopes in
`scope`.

| Scope | Allows |
|---|---|
| `translations:read` | Read the own translations, their results, the routes and the languages |
| `translations:write` | Ask for and cancel translations, and translate short texts at once |
| `translations:read_all` | Read the translations of every requester, also those asked for by orders |
| `operations:read` | Queue, metrics and the capacity of the engine |

A translation of another requester answers `404`, as if it did not exist.

## Orders and events

The service takes two orders and publishes six events on the topic exchange
`EVENT_EXCHANGE`, each with the routing key `<EVENT_NAMESPACE>.<name>`. Every message has
`uuid` and `fired_at`, and every event names its request by `request.uuid` and
`request.reference`, nothing else. `docs/api/asyncapi.yaml` describes them all.

| Message | Kind | When |
|---|---|---|
| `translate_content` | order | Someone wants texts, segments or a document translated |
| `cancel_translation` | order | Someone no longer wants it, or wants what is left of it erased |
| `translation_started` | event | The first block of a request started |
| `translation_completed` | event | One target language is done: its whole content, in ordered parts when needed |
| `translation_failed` | event | One target language failed (with `target_language`), or the whole request (without it) |
| `translation_request_completed` | event | Every target language of a request has ended |
| `translation_canceled` | event | A cancellation was applied |
| `notification_generated` | event | A background job ended in FAILED |

A request ends with exactly one of `translation_request_completed`, `translation_failed`
without `target_language`, or `translation_canceled`. Orders may arrive in any order: a
cancellation before its request leaves the request canceled. Whoever consumes
`translation_completed` joins the parts of a language by `part.index` and checks the result
against `sha256`.

### Securing the messages

Every layer is optional and off by default; each one is turned on by itself.

| Layer | How | Off |
|---|---|---|
| TLS to the broker | `RABBITMQ_URL=amqps://…`; `NODE_EXTRA_CA_CERTS` for a private certificate authority | `amqp://` |
| Sign what the service publishes | `EVENT_SIGNING_KEY_FILE`: an Ed25519 private key in PEM; the signature travels in the headers `x-signature-key` and `x-signature` | leave it empty |
| Check what the service takes | `EVENT_SIGNATURE_CHECK=verify` rejects wrong signatures and unknown keys and takes unsigned messages; `require` also rejects unsigned ones. `EVENT_TRUSTED_KEYS_FILE` lists the trusted public keys, each optionally limited to some message types | `off` |
| Seal sensitive fields | `EVENT_RECIPIENT_KEYS_FILE` lists the X25519 public key of each receiver by namespace; a sensitive field is sealed for its receiver when its key is there | leave it empty |
| Open sealed fields | `EVENT_ENCRYPTION_KEY_FILE`: one or more X25519 private keys in PEM. `EVENT_ENCRYPTION_CHECK=require` rejects a message whose expected sealed fields came in clear | `off` |

The messages of this service carry no field that needs sealing; signing and checking apply as for any service.

`node dist/main.keys.js --event-keys --namespace <EVENT_NAMESPACE>` prints both private keys
and the entries the other services add to their files. The signing key may sign the events
of its namespace; a service that sends orders to others lists every type with `--types`
(for example `--types example-requester.*,example-receiver.process_file`). Keys are named by their fingerprint,
so a key is rotated by listing the new one next to the old one and restarting. A rejected
message is acknowledged and logged, never retried. On RabbitMQ, give every service its own
user, with write permission on the exchange and read permission only on its own queues.

## The translation engine

`engine/` holds the engine, in Python, with its own image and tests. It has no public
port and answers only the control plane, with the token. Its catalogue says which model
serves each pair of languages; the models are put inside the image when it is built, so
nothing is downloaded while it works.

| Variable | Default | What |
|---|---|---|
| `ENGINE_PORT` | `8091` | Port of `engine/v1` |
| `ENGINE_TOKEN_FILE` or `ENGINE_TOKEN` | | The shared token |
| `ENGINE_MODEL` | `opus-mt` | The model, by its name in the table below; `fake` answers without models, for tests |
| `ENGINE_LANGUAGES` | `en,es,fr,it,pt` | The languages a many-to-many model translates between; `opus-mt` has its own fixed pairs |
| `ROUTES_FILE`, `MODEL_DIR` | built-in, `/models` | A catalogue of your own models and routes, and where the models live |
| `ENGINE_MEMORY_SHARE` | `0.8` | Part of the memory of the container used as budget |
| `ENGINE_SLOTS`, `ENGINE_THREADS_PER_SLOT`, `ENGINE_BATCH_TOKENS` | measured | Set by hand what the engine otherwise plans from its cores, its memory and its models; slots × threads stay within the cores, threads per slot that do not fit are cut, and the tokens per batch are cut so that every slot fits in the memory |
| `ENGINE_MAX_ITEMS`, `ENGINE_MAX_ITEM_CHARS` | `5000`, `20000` | Largest call it takes |

### Models

| `ENGINE_MODEL` | Model | Pairs | Quality (COMET) | Words per second | Licence |
|---|---|---|---|---|---|
| `opus-mt` (default) | OPUS-MT tc-bible-big, two models | The 20 pairs of English, Spanish, French, Italian and Portuguese | 87.4 | 171 | Apache-2.0 |
| `nllb-200-600m` | NLLB-200 distilled 600M | Any pair of the languages in `ENGINE_LANGUAGES` | 86.4 | 69 | CC BY-NC 4.0: not for commercial use |
| `nllb-200-1.3b` | NLLB-200 distilled 1.3B | The same | 87.2 | 14 | CC BY-NC 4.0: not for commercial use |
| `m2m100-418m` | M2M100 418M | The same | 84.7 | 68 | MIT |
| `m2m100-1.2b` | M2M100 1.2B | The same | 86.5 | 14 | MIT |

Quality (COMET, from 0 to 100) was measured on the same 30 test sentences per direction
in the 20 pairs of the default model for every engine, and speed over the 200 or 30
sentences per direction each engine translated, on 8 cores without a graphics card;
differences of less than one point of quality are not conclusive. The study in
[docs](docs/en/studies/translation-engines.md) has every figure and the engines that were
left out. OPUS-MT is the best and by far the fastest in those five languages, and the
only one that says which words of the original each translated word comes from, which is
what keeps the words of every timed segment in that segment when a sentence spans several
of them; the other models share a sentence among its segments by length. NLLB-200 and M2M100 are
there for other languages: NLLB-200 knows 200 and M2M100 100.

The image is built with the models of one choice inside, and starts with that choice:

```bash
docker build --target runtime -t translation-service-engine:nllb \
  --build-arg ENGINE_MODEL=nllb-200-600m --build-arg ENGINE_LANGUAGES=en,es,de,nl,pl engine
```

With Docker Compose the same two values are `TRANSLATION_ENGINE_MODEL` and
`TRANSLATION_ENGINE_LANGUAGES`, followed by `docker compose build engine`.
`GET /v1/routes` lists every pair the service translates with its model, and
`GET /v1/operations/engine` the model chosen. Models of your own, or several models with
the score each pair got so that the best one serves it, go in a routes file
(`ROUTES_FILE`) with the fields of `engine/translation_engine/library.py`; the adapters
are `opus-mt`, for any OPUS-MT model, and `multilingual`, for NLLB-200 and M2M100 models
already converted to CTranslate2.

## Development

```bash
npm ci
docker compose -f tests/compose.yaml up -d   # PostgreSQL and RabbitMQ
npm run lint && npm run typecheck
node tools/validate-contracts.mjs
node tools/build-postman.mjs                 # the Postman collection, written from the OpenAPI document
npx vitest run                               # unit, integration and contract tests
docker build --target test -t translation-engine:test engine && docker run --rm translation-engine:test
```

The tests of the control plane talk to a stand-in for the engine with the same interface
(`tests/support/fake-engine.ts`); the tests of the engine use a model without weights. On
Windows run vitest from PowerShell: from Git Bash it can load itself twice because of how
the drive letter is written.

The code follows one folder per feature under `src/modules`, one class per file, TSDoc on
every class and public member, and Zod at every edge. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

The full documentation is published on the Didactika documentation site, in English
and Spanish, from `docs/en` and `docs/es`:

- [Getting started](docs/en/getting-started/overview.md): what the service does,
  installation and a first request.
- [Concepts](docs/en/concepts/how-it-works.md) and [guides](docs/en/guides/translate-texts-now.md):
  texts, timed segments, documents, following and canceling, orders, models, deployment and
  operation.
- [Postman](docs/en/guides/postman.md): the collection in `docs/_assets/postman/`, built
  from the OpenAPI document.
- [Reference](docs/en/reference/api.md): API, events, errors, models and every
  environment variable.
- [Studies](docs/en/studies/overview.md): every translation engine, route, alignment and
  load measurement behind the defaults.
- [Technical documentation](docs/en/technical/README.md): the RUP model of the service
  (domain, requirements, analysis, design and implementation), one card per use case.
- [OpenAPI](docs/api/openapi.yaml) and [AsyncAPI](docs/api/asyncapi.yaml): the contracts,
  with examples; the tests check the service against both.
- [Changelog](CHANGELOG.md).
