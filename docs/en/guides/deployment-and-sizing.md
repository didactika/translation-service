---
title: Deployment and sizing
summary: How many processes of each kind to run, how many cores and how much memory to give them, how the settings relate to each other and to the figures of the study, and what to know about Docker Compose, Kubernetes, network policies and updates.
order: 110
---

This guide sizes a deployment. The engine does the translating, so most of the sizing is about the engine and about matching the workers to it. [Blocks and capacity](page:concepts/blocks-and-capacity) explains the terms used here.

## How many processes

| Process | How many | Notes |
|---|---|---|
| `api` | 2 or more | Keeps no state. The Kubernetes base runs 2, with a disruption budget that keeps at least 1 |
| `worker` | 1 or more | Each worker takes jobs from the shared queue; a job is never taken by two. Add workers when one cannot keep the engine busy |
| `subscriber` | 1, only with orders | Not needed when everything is asked through the API |
| `publisher` | 1, only with events | Not needed with `EVENTS_ENABLED=false` |
| Engine | 1 | The Kubernetes base runs one, replaced all at once on an update |
| Migration | Once per version | Before the new processes start |

## Resources

The Kubernetes base asks for these resources:

| Container | Processor requested | Processor limit | Memory requested | Memory limit |
|---|---|---|---|---|
| `api` | 0.1 core | None | 192 MiB | 512 MiB |
| `worker` | 0.1 core | None | 256 MiB | 768 MiB |
| `subscriber` | 0.05 core | None | 128 MiB | 256 MiB |
| `publisher` | 0.05 core | None | 128 MiB | 256 MiB |
| `migrate` | 0.05 core | None | 128 MiB | 512 MiB |
| Engine | 4 cores | 4 cores | 6 GiB | 8 GiB, and a temporary space of 1 GiB |

With its limit of 4 cores the engine plans from 4 cores: with the default model, 1 slot of 4 threads. The example overlay sets `WORKER_CONCURRENCY=1` to match that single slot. If you raise the processor limit of the engine, raise `WORKER_CONCURRENCY` with the slots it plans.

The processes of the control plane need little. The repository measured them on a workstation with 32 cores and 24 GiB of memory for Docker, with PostgreSQL 17 and the engine running its model without weights (`ENGINE_MODEL=fake`), so that only the work of the service around the model counts: 40 requests asked for at once, each of 500 timed segments into three languages, with one API, one worker (`WORKER_CONCURRENCY=4`, `BLOCK_UNITS=50`) and one engine.

| Figure | Value |
|---|---|
| The 40 requests accepted | 682 ms |
| All 40 completed: plans, 1,200 blocks, 120 assemblies and their events | 47 s |
| Segment translations per second, without the model | about 1,275 |
| Memory of the API, the worker and the engine after the run | 104 MiB, 198 MiB, 24 MiB |

With real models the speed is that of the models on the cores the engine has; the service adds a few milliseconds per block. The engine needs the cores and memory of its models.

To measure it again on your machine, start the service and run the benchmark of the repository:

```bash
docker compose -f etc/compose/docker-compose.yaml up -d          # or any deployment
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… COUNT=40 SEGMENTS=500 TARGETS=en,fr,pt \
  node tools/bench.mjs
```

It prints how long the requests took to be accepted and to complete, and the segment translations per second. `GET /v1/operations/metrics` gives the average time of each call to the engine, and `GET /v1/operations/engine` its slots.

## How the figures relate

```text
cores of the engine   ──►  threads per slot (4)  ──►  slots by cores
memory of the engine  ──►  budget × 0.8  − weights ──►  slots by memory
slots = the smaller of the two
WORKER_CONCURRENCY × number of workers ≈ slots
```

1. **Give the engine a processor limit.** It plans from the CPU quota of its container. Without one, as in the Compose file, it counts every core of the machine, and may plan more slots than it really gets. The Kubernetes base sets a limit of 4 cores.
2. **Give it memory for the weights and the slots.** With the default model: 1536 MiB for the weights plus 512 MiB per slot, divided by `ENGINE_MEMORY_SHARE` (0.8). For 2 slots, (1536 + 2 × 512) / 0.8 = 3200 MiB.
3. **Match the workers to the slots.** All the workers together should run about as many blocks as the engine has slots: `WORKER_CONCURRENCY` = slots ÷ workers. More only makes blocks wait for a free slot; fewer leaves slots idle.
4. **Leave room for `POST /v1/translate`.** Its calls use the same slots. If you use it a lot, give the engine a slot more than the workers ask for.

`GET /v1/operations/engine` shows the cores, slots, threads, batch and memory budget the engine planned. The first line of its log gives the cores, the memory, the slots, the threads and the largest batch in tokens.

### An example

An engine with 8 cores and 4 GiB, one worker, the default model:

| Value | Planned |
|---|---|
| Budget | 4096 MiB × 0.8 = 3276 MiB |
| Threads per slot | 4 |
| Slots by cores | 8 ÷ 4 = 2 |
| Slots by memory | (3276 − 1536) ÷ 512 = 3 |
| Slots | 2 |
| `WORKER_CONCURRENCY` | 2 |

## What the study measured

The [study on workers and batches](page:studies/workers-and-batches) translated a Spanish test set of 791 timed segments spanning one hour (9,163 words) into Portuguese, French, Italian and English on 8 cores of the test machine, an Intel Core i9-14900KF without a graphics card, in a container of 4 GB:

| Translations at once × threads each | Tokens per batch | Seconds | Peak memory |
|---|---|---|---|
| 1 × 8 | 2048 | 108.4 | 2.23 GB |
| 2 × 4 | 2048 | 69.5 | 3.01 GB |
| 2 × 4 | 1024 | 64.4 | 2.27 GB |
| 4 × 2 | 1024 | 46.8 | 3.47 GB |
| 4 × 2 | 512 | 50.6 | 1.94 GB |

Several translations at once with few threads each are faster than one translation with many threads, and the size of the batch drives the memory. The operating point of the study is four translations at once with 2 threads each and batches of 512 tokens: 50.6 seconds for the hour into four languages, with a peak of 1.94 GB, against 108.4 seconds and 2.23 GB for one translation with 8 threads. The study does not recommend settings whose memory comes within 1.5 GB of the limit of the container.

The three columns of the study correspond to three settings of the engine: the translations at once are its slots, the threads each are its threads per slot, and the tokens per batch its batch. By default, on 8 cores, the engine plans 2 slots of 4 threads with batches of 2048 tokens for OPUS-MT: the row of 69.5 seconds and 3.01 GB.

### Reproducing the study's operating point

To run the engine as the study points to, on 8 cores with the default model:

```bash
ENGINE_SLOTS=4
ENGINE_THREADS_PER_SLOT=2
ENGINE_BATCH_TOKENS=512
```

and, with one worker, `WORKER_CONCURRENCY=4`. Values set by hand are used as they are: the engine does not check that they fit in its memory. These settings were measured by the study, not inside this service. Measure on your own machine before you rely on these figures: the cores of the test machine are faster than those of the machine the study planned for, and of two kinds.

## Docker Compose

- The engine container has a memory limit of `TRANSLATION_ENGINE_MEMORY` (8 GB by default) and no processor limit: it counts every core of the machine. To give it fewer, add a processor limit to the container, or set `ENGINE_SLOTS` and `ENGINE_THREADS_PER_SLOT` in `engine.env`.
- The example `translation-service.env` sets `WORKER_CONCURRENCY=4`; adapt it to the slots.
- To run more workers: `docker compose up -d --scale worker=2`, and set `ENGINE_WORKER_REPLICAS=2`, so that the two workers together never send the engine more blocks than it has slots. The API is not counted: its calls are urgent.
- Only the API publishes a port on the machine (`TRANSLATION_PORT`, 3000). Put a reverse proxy with HTTPS in front of it.

## Kubernetes

- **Processor limit of the engine.** The base limits the engine to 4 cores and 8 GiB, so the engine plans from 4 cores. Change the limit in your overlay to the cores the engine should plan for.
- **Workers.** The example overlay runs one worker with `WORKER_CONCURRENCY=1`, matching the single slot of the engine. Scale the deployment `translation-service-worker` and adapt `WORKER_CONCURRENCY` in the config map when the engine has more slots. The base sets `ENGINE_WORKER_REPLICAS=1`: each worker sends the engine at most its slots divided by this. Change it whenever you scale the workers; the API replicas do not count, since their calls are urgent and go ahead of every block.
- **Network policies.** The base allows traffic to the API from its own namespace and from the namespace named `ingress`, to the engine only from the API and the workers, and to the other processes from nobody. Adapt the namespace of your ingress controller. The policies only control incoming traffic: the processes must still reach PostgreSQL and, with events, RabbitMQ.
- **Probes.** The API is ready when its database answers (`/health/ready`) and alive while it runs (`/health/live`). The engine is ready when its models are loaded (`/engine/v1/health`), with up to ten minutes to start. The worker, subscriber and publisher have no probe.
- **Shutdown.** The base gives the worker 60 seconds to stop, and the engine 120 seconds.

## Updating

1. Run the migration job of the new version.
2. Update the API: the base replaces its pods one at a time and never has fewer than the replicas asked for.
3. Update the worker, the subscriber and the publisher.
4. Update the engine. It is replaced all at once: while it starts and loads its models, `POST /v1/translate` answers `503`, and blocks find no engine and are tried again, each failure spending an attempt. With the default 10 attempts the waits of a block add up to about 8.5 minutes on average and at most about 17 minutes, which covers the update; a block that spends them all fails its language with `engine_unavailable`. Raise `WORKER_MAX_ATTEMPTS` only if the engine takes longer than that to come back, for example on a first start that has to fetch its weights.

A worker stopped in the middle of a block leaves it reserved; another worker takes it when the reservation expires, after five minutes, and translates it again.
