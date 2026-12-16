---
title: Blocks and capacity
summary: How the work of a request is cut into blocks, how the engine decides how many blocks it translates at once, what happens when it is full and how to match the workers to it.
order: 50
---

Two things decide how fast the service translates: how the work is cut, and how much of it the engine runs at the same time. This page explains both and the settings that control them.

## Blocks

A *block* is a group of pieces of one request, for one target language, all in the same source language, that the engine translates in one call. The plan of a request cuts the pieces to translate into blocks of at most `BLOCK_UNITS` pieces (200 by default, from 1 to 5000).

| Kind of content | How blocks are made |
|---|---|
| Segments | Runs of consecutive segments in the same language, in their order. A block is cut after a segment that ends a sentence when there is one in its last fifth, so that the engine receives whole sentences |
| Loose texts and documents | The pieces of each language together, whatever their order |

| Property | Why it matters |
|---|---|
| Every block is independent | Blocks run in any order, on any worker, several at once |
| Every block is saved on its own | A crash repeats only the blocks that were running |
| A block has one source language and one target language | The engine needs one route to translate it |

A smaller `BLOCK_UNITS` gives more, smaller jobs: less work is repeated after a crash and the work spreads over more slots, at the price of more calls to the engine. A larger one does the opposite. For segments, a block of a few hundred segments gives the engine room to join them into whole sentences. Inside the engine, blocks of 100, 200 and 400 segments translated as many words per second; a smaller block took less time and memory, and a new request got a slot sooner, since slots free up at the end of every block.

The progress of a target language is counted in blocks: `blocks.done` of `blocks.total`.

## Slots

The engine does not take every call it receives. It has a fixed number of *slots*; a slot is the right to translate one block at a given moment. A call that finds a free slot takes it and gives it back when it ends.

Each slot needs processor cores and memory:

- it works with a team of *threads*, the processor cores one translation uses at the same time;
- it needs memory of its own while it translates, on top of the memory the weights of the models take once.

## Batches

Inside a call, the engine does not give the texts to the model one by one. It groups them in *batches*, which go through the model together. The size of a batch is counted in *tokens*, the pieces of words a model reads: at most 2048 tokens for OPUS-MT, 1024 for NLLB-200 600M and M2M100 418M, and 512 for NLLB-200 1.3B and M2M100 1.2B, and less when the memory of the container does not hold every slot with a batch that large. `ENGINE_BATCH_TOKENS` sets one value for every model.

Larger batches are faster and take more memory: every token of a batch in flight holds memory until the batch ends, because the model keeps four hypotheses of every sentence with their caches. In the [study on workers and batches](page:studies/workers-and-batches), a Spanish test set of 791 timed segments spanning one hour (9,163 words) translated into four languages on 8 cores of the test machine, with one translation of 8 threads, took 108.4 seconds with batches of 2048 tokens and 216.9 seconds with batches of 512, and the peak memory went from 2.23 GB to 1.06 GB. [Efficiency of the engine](page:studies/engine-efficiency) measured the memory per token of every model inside the engine.

## How the engine plans its capacity

When it starts, the engine measures the processor cores and the memory its container may use, and plans from them:

| Value | How it is planned |
|---|---|
| Cores | The processor limit of the container (its CPU quota), or every core of the machine when it has none |
| Memory | The memory limit of the container, or all the memory of the machine when it has none |
| Memory budget | Memory × `ENGINE_MEMORY_SHARE` (0.8 by default) |
| Threads to plan the slots with | 4, or the number of cores when there are fewer than 4 |
| Slots | Cores divided by the threads to plan with, one less while each slot would get fewer than 256 tokens per batch, and at least 1 |
| Tokens per batch | (Budget − memory of every model once loaded) divided by the slots and by the memory per token of the model that needs the most, in steps of 64, at most the batch of each model |
| Threads per slot | The cores divided by the slots, at most 8: the slots share every core, also when `ENGINE_SLOTS` fixes them |

The memory figures of each model come from the library of the engine, measured inside it (see [Efficiency of the engine](page:studies/engine-efficiency)) with a margin:

| Model | Loaded once | Per token of a batch in flight | Largest batch |
|---|---|---|---|
| OPUS-MT, two models | 384 MiB each, 768 MiB in all | 400 KiB | 2048 tokens |
| NLLB-200 600M | 896 MiB | 1024 KiB | 1024 tokens |
| NLLB-200 1.3B | 1664 MiB | 1536 KiB | 512 tokens |
| M2M100 418M | 640 MiB | 800 KiB | 1024 tokens |
| M2M100 1.2B | 1408 MiB | 1536 KiB | 512 tokens |

An example with the default model in a container limited to 8 cores and 3.5 GiB (3584 MiB), the production container:

```text
budget           = 3584 MiB × 0.8                      = 2867 MiB
slots            = 8 cores / 4 threads                 = 2
tokens per batch = (2867 − 768) MiB / (2 × 400 KiB)    = 2687, at most the 2048 of OPUS-MT = 2048
threads per slot = 8 / 2                               = 4
planned peak     = 768 MiB + 2 × 2048 × 400 KiB        = 2368 MiB
```

With `ENGINE_SLOTS=4` in the same container, each slot gets 2 threads and 1280 tokens per batch (planned peak 2768 MiB); with `ENGINE_SLOTS=8`, 1 thread and 640 tokens.

### Where the threads go

Every thread the engine computes with is counted against the cores: `slots × threads per slot` stays within them. Each model keeps one team of the threads of a slot for every slot (`inter_threads` and `intra_threads` of CTranslate2). A call cuts its sentences into batches of similar length itself and hands them to its model one after another, so it uses one team at a time: however many models the calls use, the engine never computes with more teams than it has slots. The tokenizers, the arithmetic of NumPy and OpenMP left to itself run on one thread.

In the same container of 8 cores and 3.5 GiB, the engine plans:

```text
slots            = 2
threads per slot = 8 / 2                         = 4
threads          = 2 × 4                         = 8 of 8 cores
```

Each model then has 2 teams of 4 threads, and at most 2 calls, one team each, compute at once. The first line of the log of the engine says the same, with the memory it plans for at its peak and the allocators it set:

```text
[engine] 8 cores, 3.5 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1
```

Every model keeps its teams for every slot, so with two models the engine holds twice as many threads as it computes with. They wait without spinning once a batch ends (the measured idle engine used 0.02 to 0.05 cores), but OpenMP counts them: in a container restricted to a set of cores (`--cpuset-cpus`, or the static CPU manager of Kubernetes), more threads than those cores make OpenMP stop spinning between the steps of a batch, and the engine used 4.8 of its 8 cores instead of 7.7. A container limited by a CPU quota, as in production, does not have this problem. The engine warns at start when its models hold more threads than the processors it sees. See [Efficiency of the engine](page:studies/engine-efficiency).

`GET /v1/operations/engine` shows the plan in use. With 16 cores and a budget of 12 GiB:

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 4,
  "threads_per_slot": 4,
  "thread_budget": { "slots": 16, "total": 16, "cores": 16 },
  "batch_size": 2048,
  "memory_budget_bytes": 12884901888,
  "model": "opus-mt",
  "languages": ["en", "es", "fr", "it", "pt"],
  "models": ["from_romance", "to_romance"]
}
```

`batch_size` is the batch in tokens; `thread_budget` gives the threads of the slots and their total against the cores; `model` is the value of `ENGINE_MODEL`, or `null` when a routes file names the models.

### Setting the plan by hand

Three variables of the engine replace the planned values. `0`, the default, means "plan it".

| Variable | Replaces |
|---|---|
| `ENGINE_SLOTS` | The number of slots |
| `ENGINE_THREADS_PER_SLOT` | The threads of each slot, cut to the cores divided by the slots when they do not fit; the log says so |
| `ENGINE_BATCH_TOKENS` | The batch of tokens of every model |

A value set by hand is used as it is. When the slots and the batch fixed by hand need more than the memory budget, the log says so (`more than the budget … lower ENGINE_SLOTS or ENGINE_BATCH_TOKENS`). With `ENGINE_SLOTS` alone, the tokens per batch are still planned from the memory. [Deployment and sizing](page:guides/deployment-and-sizing) explains when to set them and gives the values the study measured.

## When the engine is full

A call that finds no free slot is not queued inside the engine. The engine answers at once with `429` and the header `Retry-After: 2`, which says in how many seconds to try again.

- A block goes back to the queue for that time plus a random extra of up to half of it, so that waiting blocks do not all come back at the same instant. This wait does not count as an attempt: a block can wait for a free slot as often as needed and never fails for it. If the engine does not say how long to wait, the block waits `ENGINE_BUSY_RETRY_MS` (2000 ms).
- `POST /v1/translate` answers `503 engine_busy`, and the caller tries again a few seconds later.

Because the engine refuses instead of queuing, its memory use has a ceiling. Work waits in the queue of the database, never in the memory of the engine.

> [!NOTE]
> This `429` travels between the control plane and the engine, inside the service. A requester never sees it. The `429` a requester may see is `rate_limited`, the limit of requests per minute of the API.

## Workers and slots

A worker runs up to `WORKER_CONCURRENCY` blocks at once (8 by default) and up to `WORKER_PLAN_CONCURRENCY` plans (2 by default). Each block is a call that needs a slot.

| Workers ask for | Effect |
|---|---|
| Fewer blocks than there are slots | Slots stay free: the engine could do more |
| About as many blocks as there are slots | The engine is fully used and little work is refused |
| Many more blocks than there are slots | Nothing breaks, but the engine refuses many calls and blocks spend their time waiting and asking again |

The rule is: leave `WORKER_CONCURRENCY=0` and set `ENGINE_WORKER_REPLICAS` to the number of workers. Each worker then sends the engine at most its slots divided by the workers, rounded down, and runs twice that many blocks, so that a slot never waits while a block reads or writes the database. Keep the slots a multiple of the workers: with 4 slots and 3 workers each sends 1 and a slot stays idle, and with 2 slots and 3 workers one call too many is refused; the worker writes either in its log. The calls of `POST /v1/translate` use the same slots, ahead of every block.

## Sharing the slots between requests

The blocks of one large request could otherwise take every slot while other requests wait. The worker shares the slots: with S slots and N requests that have blocks running or ready to run, each request may have at most `ceil(S / N)` calls in the engine at once, which is twice that many blocks running in the workers. The share counts requests, not target languages: a request into five languages is one piece of work for whoever asked, and counting its languages would give it five times the share of a request into one.

Within that share, blocks are taken in the usual order: a request asked for through the API before the orders of the bus, then `high`, `normal`, `low`, then the oldest. Among requests of the same priority, every request gets its first block before any gets its second, so a request that arrives while a long one runs starts at the next free slot.

| Slots | Requests with blocks | Calls in the engine per request, at most | Blocks running, oldest request first |
|---|---|---|---|
| 2 | 1 | 2 | 4 |
| 2 | 2 | 1 | 2 and 2 |
| 2 | 3 | 1 | 2, 1 and 1 |
| 4 | 3 | 2 | 3, 3 and 2 |
| 8 | 3 | 3 | 6, 5 and 5 |

The workers together run at most twice as many blocks as the engine has slots; when the shares add up to more, every request gets one block before any gets another, and the oldest go first.

A request that has no more blocks leaves its share to the others at once. `WORKER_BLOCKS_PER_REQUEST` replaces the fair share with a fixed number of blocks per request at once; `0`, the default, is the fair share.

## Limits of one call to the engine

| Variable of the engine | Default | Limit |
|---|---|---|
| `ENGINE_MAX_ITEMS` | `5000` | Most texts or segments in one call |
| `ENGINE_MAX_ITEM_CHARS` | `20000` | Most characters in one text or segment |

The engine also refuses a call whose body is larger than 32 MiB. A call over a limit is answered with `400 invalid_request`, which the block treats as a failure of the engine: it tries again until it runs out of attempts, and then its language fails with `engine_unavailable`. Keep `BLOCK_UNITS` and `IMMEDIATE_MAX_TEXTS` at most `ENGINE_MAX_ITEMS`, and `UNIT_MAX_CHARACTERS` at most `ENGINE_MAX_ITEM_CHARS`; the defaults already are.
