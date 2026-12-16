---
title: Efficiency of the engine
summary: How the engine itself uses 8 cores and 3.5 GiB, measured in a container like the production one - slots and threads, tokens per batch, memory allocators, OpenMP waiting, memory of every model, blocks, a long run and the worker - and the defaults that follow.
order: 55
---

The [study on workers and batches](page:studies/workers-and-batches) measured OPUS-MT outside the service. This page measures the engine of the service itself, as it runs in production: one container limited to 8 cores and 3.5 GiB (3584 MiB) without swap, on a machine whose other cores run other workloads. It answers how many slots and threads to run, how large a batch, what the memory really is, whether threads spin while idle, and whether any slot sits idle while work waits. The engine changed as a result; the last two sections give what changed and the configuration that follows.

## How it was measured

| Item | Value |
|---|---|
| Machine | Intel Core i9-14900KF, no graphics card, Docker on WSL2; the engine pinned to 8 of its efficiency cores (20 to 27) while other workloads used the rest |
| Container of the engine | `--cpus 8 --cpuset-cpus 20-27 --memory 3584m --memory-swap 3584m`, like the production pod (limits of 8 cores and 3584 MiB) |
| Engine | The image of the service, `runtime-base` target, with the converted models in a volume |
| Text | Invented timed segments generated from phrase banks in Spanish, English, French, Italian and Portuguese: about 10 words per segment, pauses now and then, sentences across segments |
| Scenarios | **c1**: one request of 800 segments in Spanish into 4 languages (about 32,000 words to translate). **c2**: two requests of 800 segments, English and French, into 2 languages each. **c6**: six requests of 270 segments in five source languages, into 2 languages each |
| Feeding | As the worker does: blocks of `BLOCK_UNITS` segments (400 unless said), as many calls at once as the engine has slots, at most `ceil(slots / requests)` per request, the request with the fewest calls first |
| Sampling | Inside the container every 0.25 s: memory of the cgroup and its peak, anonymous memory, resident memory of the engine, threads, threads ready to run, processor time, throttling |
| Measures | Words per second (source words of every block translated, over the time of the scenario); seconds per block (median); slots busy (from `/metrics`, every 0.1 s); cores used; runnable threads; peak memory |

The benchmark is in `tools/engine-bench/` of the repository: `bench.mjs` runs a plan, `table.mjs` prints the results, and `plans/` holds the plans of this page.

### How far to trust the figures

The other cores of the machine ran other heavy workloads during the measurements. They share the memory and the caches of the processor, so the same scenario on the same configuration gave speeds up to 2 times apart between runs. Each configuration of the final comparison therefore ran in two rounds, in opposite order, and the tables give the median and the range. Differences of less than 20 % in words per second are not conclusive; memory, cores used, threads and the time of a block repeat closely.

### The cores of a pinned container are not the cores of production

A container pinned to 8 cores (`--cpuset-cpus`) shows 8 processors to OpenMP, the library CTranslate2 computes with. Each model keeps one team of threads per slot, so with the two models of OPUS-MT the engine holds twice as many threads as it computes with. When OpenMP sees more threads than processors, it stops spinning between the steps of a batch and puts its threads to sleep, as if `OMP_WAIT_POLICY=PASSIVE` were set. The production pod has a quota of 8 cores but no cpuset: OpenMP sees the 30 processors of the node and keeps spinning.

| Same work: Spanish into Portuguese and French, 2 slots × 4 threads, 1024 tokens | Cores used | Words per second |
|---|---|---|
| Both models of OPUS-MT loaded, container pinned to 8 cores | 4.5 to 4.8 | 201 to 431 |
| Only the model that translates loaded, container pinned to 8 cores | 7.7 | 310 |
| Both models loaded, OpenMP shown 30 processors | 7.7 | 323 |
| Only the model that translates loaded, OpenMP shown 30 processors | 7.9 | 776 |

The cores used repeat closely; the words per second of this table come from single runs at different moments and vary with the other workloads of the machine. The final comparison therefore shows OpenMP 30 processors, as in production, with a small library loaded before the engine (`tools/engine-bench/fakecpus.c`) that answers the question of the affinity; the kernel still keeps every thread on cores 20 to 27. The first round of measurements, without it, is kept below because it is what a pinned container gets.

## Memory: the production setting ran out of memory

The production setting, 2 slots of 4 threads with batches of 2048 tokens (`ENGINE_SLOTS=2`), ran out of the 3.5 GiB of the container and was killed in 3 of the 4 runs of the engine as it was. The run that survived peaked at 3,520 MiB, 98 % of the limit.

The memory of a translation grows with the tokens of the batch in flight, but most of what the engine held was memory already freed and kept by two allocators:

- glibc gives every thread that allocates an arena of its own, up to eight per core, and memory freed in one arena is not used by another: every thread of CTranslate2 keeps the peak of its own batches;
- Intel MKL, inside CTranslate2, keeps the buffers each thread frees for that thread.

4 slots × 2 threads, 1024 tokens, scenarios c1 and c6, container pinned to 8 cores:

| Allocators | Peak memory | Words per second |
|---|---|---|
| As they were | 3,167 to 3,395 MiB | 502 to 744 |
| `MKL_DISABLE_FAST_MM=1` | 2,918 to 3,115 MiB | 666 to 790 |
| `MALLOC_ARENA_MAX=2` | 2,393 to 2,684 MiB | 711 to 772 |
| Both | 1,869 to 2,271 MiB | 656 to 755 |

Both together cut the peak by 33 to 41 % at the same speed. The engine now sets them itself when it starts, before any model is loaded (see [Environment variables](page:reference/environment-variables)). With them, the production setting peaked at 1,981 to 2,681 MiB in 12 runs, without being killed.

## Memory of every model

Each model was loaded alone with 2 slots of 4 threads and the new allocators, and translated 800 Spanish segments into Portuguese and French with batches of 512 and 1024 tokens. The memory once loaded is the anonymous memory of the idle container; the memory per token is the growth of the anonymous memory divided by the tokens of the batches in flight (2 slots × the batch).

| `ENGINE_MODEL` | Loaded | Per token in flight | Words per second, 512 / 1024 tokens | Load time |
|---|---|---|---|---|
| `opus-mt` (two models) | 673 to 683 MiB | 0.26 to 0.29 MiB | 157 / 201 | 2.6 s |
| `opus-mt`, one model only | 314 MiB | 0.33 MiB | — / 310 | 2.1 s |
| `nllb-200-600m` | 843 to 853 MiB | 0.97 to 0.99 MiB | 224 / 137 | 2.3 to 3.4 s |
| `m2m100-418m` | 600 to 603 MiB | 0.69 to 0.77 MiB | 151 / 165 | 2.7 to 3.2 s |
| `nllb-200-1.3b` | 1,584 to 1,601 MiB | 1.48 MiB | 82 / killed | 3.2 to 5.7 s |
| `m2m100-1.2b` | 1,313 to 1,317 MiB | 1.43 MiB | 68 / killed | 2.1 to 4.5 s |

With every scenario, both models of OPUS-MT in use and 4 slots, the memory per token reached 0.39 MiB. The library of the engine now gives every model the memory it takes once loaded and the memory per token, with a margin (400 KiB for OPUS-MT, 1024 KiB for NLLB-200 600M, 800 KiB for M2M100 418M, 1536 KiB for the two larger ones), and the engine plans its tokens per batch from them: the two larger models with batches of 1024 tokens were killed in 3.5 GiB, and the engine no longer plans them.

The page cache of the weights is counted in the memory of the cgroup (up to 3.5 GiB right after loading NLLB-200 1.3B) but is given back under pressure; only the anonymous memory kills a container.

Every model is loaded once, when the engine starts, and never unloaded: there is no cache of models and nothing is loaded or unloaded when the routes in use change.

## Threads while idle and while working

| Measure | Value |
|---|---|
| Cores used by the idle engine after loading | 0.02 to 0.05 |
| Cores used in the 5 seconds after a scenario ends | 0 to 0.05 |
| Threads ready to run while idle | 0 to 0.07 on average |
| Threads ready to run while translating, OpenMP shown 30 processors | 7.6 to 7.9, for 8 cores |
| Threads of the engine | 7 to 25, depending on slots and models |
| `OMP_WAIT_POLICY=PASSIVE` (4 × 2, 1024 tokens) | 374 to 402 words per second against 502 to 744 without it: 40 to 50 % slower |

The threads of CTranslate2 do not spin once a batch ends, so an idle engine adds nothing to the load of the node; while it translates, the threads ready to run match its 8 cores. Waiting passively between the steps of a batch, as `OMP_WAIT_POLICY=PASSIVE` does, makes it much slower: the engine leaves OpenMP as it is.

## Slots and threads

Each configuration ran in two rounds in opposite order with the three scenarios, and 2 × 4, 4 × 2 and 8 × 1 in three more rounds of c2 and c6, alternating their order: 12 runs each, 6 for 1 × 8. OpenMP shown 30 processors, the new allocators, blocks of 400 segments; the tokens per batch are those the engine plans for 3.5 GiB.

| Slots × threads | Tokens per batch | Words per second, median (range) | Seconds per block, median | Peak memory | Cores used | Killed |
|---|---|---|---|---|---|---|
| 2 × 4, as it was (old allocators) | 2048 | 505 (365 to 645), before it was killed | 16.6 | 3,584 MiB | 7.7 to 7.9 | In both rounds, in the second scenario |
| 2 × 4 | 2048 | 606 (505 to 863) | 10.4 | 2,681 MiB | 7.7 to 7.9 | No |
| 4 × 2 | 1280 | 660 (468 to 847) | 18.0 | 2,830 MiB | 7.6 to 7.9 | No |
| 8 × 1 | 640 | 689 (564 to 850) | 35.6 | 2,923 MiB | 6.0 to 7.8 | No |
| 1 × 8 | 2048 | 318 (218 to 511) | 7.9 | 1,444 MiB | 7.5 to 7.8 | No |

By scenario, the medians of 2 × 4, 4 × 2 and 8 × 1 were 579, 556 and 723 words per second in c1, 690, 682 and 819 in c2, and 612, 677 and 659 in c6.

- **One slot of 8 threads** leaves throughput behind: half of the others.
- **2 × 4, 4 × 2 and 8 × 1** translate within 14 % of each other, less than the noise of the machine; 8 × 1 led in two of the three scenarios. 2 × 4 gives every block in about half the time of 4 × 2 and a third of 8 × 1, with the least memory of the three, and each translation of `POST /v1/translate` runs on 4 threads. On a machine where 8 × 1 proves faster, `ENGINE_SLOTS=8` uses it; the engine then plans 1 thread and 640 tokens per slot.
- **Pinned to 8 cores** (the first round, below), 2 × 4 used only 5 cores and 1 × 8 only 3.5, so 4 × 2 and 8 × 1 looked faster. That comes from OpenMP seeing fewer processors than threads, not from the configurations.

The engine therefore keeps planning 2 slots of 4 threads on 8 cores, now with the batch planned from the memory.

### First round: container pinned to 8 cores, old allocators

| Slots × threads | 2048 tokens | 1024 tokens | 512 tokens |
|---|---|---|---|
| 1 × 8 | 205 words/s, 2,368 MiB, 3.5 cores | 162 words/s, 1,556 MiB | 109 words/s, 1,117 MiB |
| 2 × 4 | 427 words/s, 3,520 MiB, 5.3 cores; killed in another run | 407 words/s, 2,153 MiB | 327 words/s, 1,426 MiB |
| 4 × 2 | Killed (3,572 MiB) | 643 words/s, 3,440 MiB, 6.7 cores | 356 words/s, 2,220 MiB |
| 8 × 1 | Killed (3,584 MiB) | Killed (3,575 MiB) | 882 words/s, 3,454 MiB, 7.5 cores |

Medians of the three scenarios. In this round larger batches were faster with every number of slots, and the memory grew with the tokens in flight (slots × batch) until the container was killed.

## Blocks

The default plan (2 slots × 4 threads, 2048 tokens) with blocks of 100, 200 and 400 segments, in three rounds of alternating order and one earlier round that also ran c6, OpenMP shown 30 processors; the times and the memory include c6. **c1, one language** is the request of c1 into English only: 800 segments, 2 to 9 blocks.

| `BLOCK_UNITS` | Words per second, median (range), c1 and c1 one language | Seconds per block, median | Longest block | Peak memory | Slots busy |
|---|---|---|---|---|---|
| 100 | 566 (522 to 679) | 2.9 to 3.4 | 4.6 s | 1,349 to 1,798 MiB | 95 to 99 % |
| 200 | 579 (503 to 820) | 6.2 to 7.3 | 13.6 s | 1,811 to 2,011 MiB | 97 to 98 % |
| 400 | 562 (244 to 664) | 12.9 to 14.2 | 32.1 s | 1,858 to 2,077 MiB | 96 to 99 % |

The words per second do not depend on the size of the block: a block of 200 segments still fills the batches of the engine (a block of 400 makes two batches of 2048 tokens and a smaller one; a block of 200, one full batch and a small one). What changes is the time of a block, and with it how soon a slot frees up for another request, how much is repeated after a crash, and the memory. The default of `BLOCK_UNITS` goes from 400 to 200: the same speed, each block in half the time, a little less memory, for twice as many calls to the engine, which take milliseconds each.

## A long run

The scenario c6 ran 10 times in a row on the default plan (2 slots × 4 threads, 2048 tokens), 10 minutes and about 320,000 words, OpenMP shown 30 processors.

| Round | Words per second | Peak of anonymous memory | Anonymous memory 5 s after the round |
|---|---|---|---|
| 1 | 393 | 2,329 MiB | 1,879 MiB |
| 2 | 763 | 2,300 MiB | 1,529 MiB |
| 3 | 561 | 2,366 MiB | 1,579 MiB |
| 4 | 489 | 2,438 MiB | 1,570 MiB |
| 5 | 445 | 2,334 MiB | 1,649 MiB |
| 6 | 464 | 2,285 MiB | 1,591 MiB |
| 7 | 509 | 2,367 MiB | 1,606 MiB |
| 8 | 523 | 2,332 MiB | 2,057 MiB |
| 9 | 527 | 2,393 MiB | 1,865 MiB |
| 10 | 749 | 2,369 MiB | 1,876 MiB |

The peak of every round stays between 2,285 and 2,438 MiB, and the peak of the container between 2,429 and 2,511 MiB: the memory does not grow from one round to the next. After a round the engine keeps 1.5 to 2.1 GiB of the memory it used, against 674 MiB right after loading, and uses it again in the next round. The threads of the engine stayed between 21 and 25.

## The worker

| Question | Measured |
|---|---|
| Calls in flight | As many as the slots: the slots were busy 95 to 99 % of the time with 2 and 4 slots, and 78 to 97 % with 8, where the 12 blocks of c6 do not fill 8 slots twice |
| A slot idle while blocks wait | 0 to 5 seconds per scenario of 40 to 140 seconds, the time between the answer of one block and the next call; with 8 slots, up to 5 seconds |
| Refused calls (`429`) | None: the gate of the worker never sends more calls than slots |

The worker sends the engine its slots divided by `ENGINE_WORKER_REPLICAS`, rounded down. With 4 slots and 3 replicas each sends one call and a slot stays idle all the time; with 2 slots and 3 replicas, one call too many is refused. The worker now warns about both in its log. Keep the slots a multiple of the replicas.

## What changed

| Before | Now | Why |
|---|---|---|
| The allocators kept freed memory per thread | The engine sets `MALLOC_ARENA_MAX=2` and `MKL_DISABLE_FAST_MM=1` before loading any model | The production setting was killed in 3 of 4 runs; it now peaks at 2.0 to 2.6 GiB at the same speed |
| Slots bounded by a memory per slot that ignored the batch (512 MiB for OPUS-MT) | Tokens per batch bounded by the memory per token measured for every model; one slot less while a slot would get fewer than 256 tokens | The memory follows the tokens in flight, not the slots |
| Memory of OPUS-MT planned at 1,536 MiB | 768 MiB, measured 673 to 683 MiB | The weights of the two models take less than planned |
| The log gave slots, threads and the batch | It also gives the memory planned at the peak, warns when slots and batches set by hand need more than the budget, and names the allocators | Values set by hand were not checked |
| A worker said nothing when the slots did not divide among the replicas | It warns that slots stay idle or that calls will be refused | A slot could stay idle for ever |
| Nothing told when the models hold more threads than the processors OpenMP sees | The engine warns at start, with what to change | In a pinned container the engine used 4.8 of its 8 cores |
| `BLOCK_UNITS` of 400 | 200 | The same words per second, each block in half the time and with less memory |
| 2 slots × 4 threads planned on 8 cores | Unchanged | It is as fast as the others within the noise, with the shortest blocks and the least memory |

## Recommended configuration

For production, one node of 30 cores and 11.7 GB shared with other workloads, the engine with 8 cores and 3.5 GiB:

| Setting | Value | Note |
|---|---|---|
| Processor limit of the engine | 8 cores, as a quota (not a cpuset) | The engine plans from it |
| Memory limit of the engine | 3584 MiB | Peak measured with this version: 2.0 to 2.6 GiB |
| `ENGINE_SLOTS` | `2`, or unset | The engine plans 2 by itself on 8 cores |
| `ENGINE_THREADS_PER_SLOT`, `ENGINE_BATCH_TOKENS` | Unset | Planned: 4 threads and 2048 tokens |
| `ENGINE_MEMORY_SHARE` | `0.8` | A budget of 2.8 GiB; the planned peak, 2.3 GiB, leaves 1.2 GiB to the limit |
| `MALLOC_ARENA_MAX`, `MKL_DISABLE_FAST_MM`, `OMP_WAIT_POLICY` | Unset | The engine sets the first two; the third must stay unset |
| `ENGINE_WORKER_REPLICAS` | The workers, a divisor of the slots (1 or 2 with 2 slots) | |
| `WORKER_CONCURRENCY` | `0` | Twice the slots of the engine, read from it |
| `BLOCK_UNITS` | `200`, the new default | Same speed as 400, each block in half the time |
