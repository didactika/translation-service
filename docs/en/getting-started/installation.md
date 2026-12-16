---
title: Installation
summary: What the service needs, how to start it with Docker Compose step by step, how to check that it runs, how to deploy it on Kubernetes and how to update it.
order: 20
---

This page installs the service from its repository. The first part uses Docker Compose on one machine; the second uses Kubernetes. Both use the files under `etc/` of the repository.

## Requirements

| What | Why | Notes |
|---|---|---|
| Docker with the Compose plugin | Runs the containers | The Compose file is `etc/compose/docker-compose.yaml` |
| Memory | The engine keeps the weights of its models in memory, plus the memory of each translation that runs at once | The Compose file limits the engine to 8 GB (`TRANSLATION_ENGINE_MEMORY`). With the default model the engine plans 1.5 GB for the weights and 0.5 GB per translation at once. See [Blocks and capacity](page:concepts/blocks-and-capacity) |
| Processor cores | The engine plans how many blocks it translates at once from the cores it may use | The study behind the defaults gave the translation 8 cores. No graphics card is needed |
| PostgreSQL | Stores requests, results, the queue and the outbox | The Compose file starts PostgreSQL 17. Any deployment needs one database for the service |
| RabbitMQ | Carries orders and events | Only if you use the message bus. The Compose file starts RabbitMQ 4 with the `events` profile |
| Network access while building the engine image | The build downloads the weights of the models from Hugging Face | Once built, the engine never downloads anything |
| `openssl` | Creates a random token for the engine | Any other way to write 32 random bytes as text works too |

## The images

| Image | Built from | What it holds |
|---|---|---|
| `ghcr.io/didactika/translation-service:1.0.0` | `Dockerfile`, target `runtime` | The four processes of the control plane and the `keys` command |
| `ghcr.io/didactika/translation-service:1.0.0-migrate` | `Dockerfile`, target `migrate` | The database migrations |
| `ghcr.io/didactika/translation-service-engine:1.0.0` | `engine/Dockerfile`, target `runtime` | The translation engine with the models of one choice inside |

The engine image is built with the models of one choice. By default that choice is OPUS-MT, which translates between English, Spanish, French, Italian and Portuguese. To build it with another model, see [Choose a model](page:guides/choose-a-model).

## Docker Compose

### 1. Prepare the configuration

```bash
cd etc/compose
cp translation-service.env.example translation-service.env
cp engine.env.example engine.env
```

| File | Read by | What it holds |
|---|---|---|
| `translation-service.env` | `api`, `worker`, `subscriber`, `publisher`, `migrate` | The variables of the control plane: database, public address, keys file, engine address and token file, events |
| `engine.env` | `engine` | The variables of the engine. The example only sets `ENGINE_MEMORY_SHARE=0.8` |

The example of `translation-service.env` connects to the PostgreSQL container with the password `change-me`, turns events off (`EVENTS_ENABLED=false`) and sets `WORKER_CONCURRENCY=4`. Every variable is described in [Environment variables](page:reference/environment-variables).

### 2. Create the token of the engine

```bash
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
```

The control plane and the engine share this token: the engine answers only calls that carry it. It must hold at least 32 characters; `openssl rand -hex 32` writes 64. The folder `secrets` is mounted read-only into every container at `/run/secrets/translation-service`.

### 3. Create a service key

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes translations:read,translations:write,operations:read
```

| Part | Meaning |
|---|---|
| `docker compose run --rm --no-deps` | Runs one container of the `api` service once, without starting the database, and removes it afterwards |
| `--entrypoint node api dist/main.keys.js` | Runs the `keys` command of the image instead of the API |
| `--id admin` | The name of the key. It becomes part of the key and identifies who made each request |
| `--scopes …` | What the key may do. These three scopes allow every call of this guide |

The command prints two things:

```text
Key (shown once, give it to whoever will use it):
svk_admin.…

Entry for AUTH_KEYS_FILE:
{
  "id": "admin",
  "hash": "$argon2id$…",
  "scopes": ["translations:read", "translations:write", "operations:read"]
}
```

Keep the key: it is not stored anywhere and cannot be shown again. Write the entry into `secrets/keys.json`, inside a list named `keys`:

```json
{
  "keys": [
    {
      "id": "admin",
      "hash": "$argon2id$…",
      "scopes": ["translations:read", "translations:write", "operations:read"]
    }
  ]
}
```

The file holds only the fingerprint of the key, never the key itself. [Authentication](page:guides/authentication) explains how to add, rotate and revoke keys.

### 4. Start

```bash
POSTGRES_PASSWORD=change-me docker compose up -d
```

`POSTGRES_PASSWORD` is the password of the PostgreSQL container; it must match the password inside `DATABASE_URL` in `translation-service.env`. Use your own password in both places.

Docker Compose then:

1. starts PostgreSQL and waits until it answers;
2. runs `migrate` once, which creates the schemas and tables;
3. starts `api`, `worker` and `engine` once the migration has ended.

The API listens on port 3000 of the machine (`TRANSLATION_PORT` changes it). The engine has no port on the machine.

To use the message bus, set `EVENTS_ENABLED=true` in `translation-service.env` and add the profile `events`, which also starts RabbitMQ, the `subscriber` and the `publisher`:

```bash
POSTGRES_PASSWORD=change-me docker compose --profile events up -d
```

The RabbitMQ container uses the password in `RABBITMQ_PASSWORD` (`change-me` by default), which must match the one inside `RABBITMQ_URL`.

### 5. Check that it runs

```bash
curl http://localhost:3000/health/ready
```

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Then ask the engine for its capacity with the key of step 3:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

A `200` with the slots and the models means that the key works and that the API reaches the engine. The engine starts listening at once and loads its models in the background; its own health route answers `503` until they are loaded, and the Docker health check of its image allows five minutes for that.

The log of the engine says what it planned and when it is ready. On a machine with 8 cores, with the memory limit of the Compose file:

```bash
docker compose logs engine
```

```text
[engine] 8 cores, 8.0 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1
[engine] listening on port 8091
[engine] 2 models loaded, 20 routes
```

The first line gives the cores and memory the engine found, the slots and threads it planned, and the largest batch of its models, in tokens. `GET /v1/operations/engine` gives the same figures.

[First request](page:getting-started/first-request) continues from here.

## Kubernetes

`etc/kubernetes/base` holds a Kustomize base:

| Resource | What it is |
|---|---|
| `translation-service-api` | Deployment of the API, 2 replicas, with its Service on port 80 and a pod disruption budget that keeps at least one running |
| `translation-service-worker` | Deployment of the worker, 1 replica |
| `translation-service-subscriber`, `translation-service-publisher` | Deployments of the subscriber and the publisher, 1 replica each |
| `translation-service-engine` | Deployment of the engine, 1 replica, replaced all at once on an update, with a Service on port 8091 inside the cluster only |
| `translation-service-migrate` | Job that applies the migrations |
| Network policies | Only the API takes traffic; only the API and the workers reach the engine; nothing reaches the worker, subscriber or publisher |
| `translation-service` | Service account, without a token mounted in the pods |

Every container runs as a user that is not root, with a read-only root file system and no Linux capabilities.

The base expects three secrets. `etc/kubernetes/overlays/example` shows an overlay that generates them from files next to its `kustomization.yaml`:

| Secret | From | Holds |
|---|---|---|
| `translation-service-env` | `translation-service.env`, copied from `translation-service.env.example` | `DATABASE_URL` and `RABBITMQ_URL` |
| `translation-service-keys` | `secrets/keys.json` | The service keys, mounted in the API |
| `translation-service-engine` | `secrets/engine-token` | The token shared by the API, the workers and the engine |

The rest of the configuration comes from two config maps, `translation-service-config` and `translation-service-engine-config`. The example overlay adds the public address, turns events on, trusts the reverse proxy, sets `WORKER_CONCURRENCY=1` and lowers `ENGINE_MEMORY_SHARE` to 0.75.

```bash
cd etc/kubernetes/overlays/example
cp translation-service.env.example translation-service.env
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
# write secrets/keys.json as in step 3 of Docker Compose
kubectl apply -k .
```

The keys can be created with the image itself, as in step 3, or with `node dist/main.keys.js` from a copy of the repository after `npm ci` and `npm run build`.

> [!IMPORTANT]
> The engine plans its work from the processor limit of its container, not from its request. The base asks for 4 cores and 6 GiB and limits the engine to 4 cores and 8 GiB, so the engine plans from 4 cores: with the default model, 1 slot of 4 threads. The example overlay sets `WORKER_CONCURRENCY=1` to match. To give the engine more slots, raise its limit in your overlay and raise `WORKER_CONCURRENCY` with them.

The API answers on the Service `translation-service-api`. The network policy of the API accepts traffic from the pods of the same namespace and from the namespace named `ingress`; adapt it to your ingress controller.

## Updating

1. Read the changelog of the new version.
2. Run the migration of the new version before the new processes start.
3. Replace the images.

With Docker Compose, set `TRANSLATION_IMAGE`, `TRANSLATION_MIGRATE_IMAGE` and `TRANSLATION_ENGINE_IMAGE` to the new tags, or change the defaults in the Compose file, and run `docker compose up -d` again: the processes of the control plane wait for `migrate` to end before they start.

With Kubernetes, change the tags of the three images in the `images` section of your overlay, run the migration job of the new version and apply the overlay.

A worker that stops in the middle of a block leaves the block reserved; another worker takes it once the reservation expires, after five minutes. No work is lost, but it can be delayed by that time. [Deployment and sizing](page:guides/deployment-and-sizing) has more on updates.
