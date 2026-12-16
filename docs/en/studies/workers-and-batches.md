---
title: Workers and batches
summary: How many translations to run at once, with how many threads and how large a batch, measured on one hour of timed segments into four languages, what it means for sizing the engine, and how translation behaved next to another workload in the load test.
order: 50
---

A machine with several cores can run one translation with many threads, or several translations at once with fewer threads each. Each translation also gives the model its sentences in *batches*, whose size is counted in *tokens*, the pieces of words a model reads. This page gives the study that measured both, and the load test in which translation ran next to another workload.

## What was measured

| Condition | Value |
|---|---|
| Content | A Spanish test set of timed segments spanning one hour: 791 segments, 9,163 words |
| Target languages | Portuguese, French, Italian and English |
| Machine | The test machine of the study, an Intel Core i9-14900KF without a graphics card |
| Container | 8 cores, the limit of the translation container, 4 GB of memory |
| Settings | **Translations at once**: how many translations ran at the same time. **Threads each**: the processor cores each one used. **Tokens per batch**: the size of the batches given to the model |
| Measures | The seconds to translate the hour into the four languages, and the peak of memory, sampled every 0.2 seconds |

## The result

| Translations at once | Threads each | Tokens per batch | Seconds | Peak memory |
|---|---|---|---|---|
| 1 | 8 | 2048 | 108.4 | 2.23 GB |
| 1 | 8 | 1024 | 143.5 | 1.52 GB |
| 1 | 8 | 512 | 216.9 | 1.06 GB |
| 2 | 4 | 2048 | 69.5 | 3.01 GB |
| 2 | 4 | 1024 | 64.4 | 2.27 GB |
| 3 | 2 | 1024 | 53.3 | 2.79 GB |
| 3 | 2 | 512 | 54 | 1.69 GB |
| 4 | 2 | 2048 | 44.6 | 6.15 GB |
| 4 | 2 | 1024 | 46.8 | 3.47 GB |
| 4 | 2 | 512 | 50.6 | 1.94 GB |
| 4 | 2 | 256 | 62.3 | 1.33 GB |

### What the figures show

- **Smaller batches are slower.** With one translation of 8 threads, the hour took 108.4 seconds with batches of 2048 tokens, 143.5 with 1024 and 216.9 with 512. The study has no run with one translation and another number of threads, so it does not show whether more threads help one translation.
- **Several translations at once are faster.** Four at once with 2 threads each took from 44.6 seconds, with batches of 2048 tokens, to 62.3 seconds, with 256.
- **The batch drives the memory.** Four translations with batches of 2048 tokens reached 6.15 GB, more than the 4 GB of the container; the result file records no failure for lack of memory for that run. With batches of 512 tokens the same four translations stayed at 1.94 GB.
- **The point the study gives.** Four translations at once with 2 threads each and batches of 512 tokens: 50.6 seconds for the hour into four languages and 1.94 GB, against 108.4 seconds and 2.23 GB for one translation of 8 threads with batches of 2048 tokens.

The study does not recommend a configuration whose memory comes within 1.5 GB of the limit of its container: in a container of 4 GB, above 2.5 GB. Four rows of the table pass that line: 2 × 4 with 2048 tokens (3.01 GB), 3 × 2 with 1024 (2.79 GB), 4 × 2 with 2048 (6.15 GB) and 4 × 2 with 1024 (3.47 GB). Of the rest, the fastest is four translations of 2 threads with 512 tokens.

## What it means for the service

The three settings of the study correspond to three settings of the engine:

| Study | Engine | Planned by default |
|---|---|---|
| Translations at once | `ENGINE_SLOTS`, the slots | The cores divided by the threads, bounded by the memory |
| Threads each | `ENGINE_THREADS_PER_SLOT` | 4, or the cores when there are fewer |
| Tokens per batch | `ENGINE_BATCH_TOKENS` | 2048 for OPUS-MT |

On 8 cores and 4 GB, the engine plans by itself 2 slots of 4 threads with batches of 2048 tokens: the row of 69.5 seconds and 3.01 GB. To run the point of the study, set `ENGINE_SLOTS=4`, `ENGINE_THREADS_PER_SLOT=2` and `ENGINE_BATCH_TOKENS=512`, and match `WORKER_CONCURRENCY` to the 4 slots. The engine itself was not measured with these settings by the study. See [Deployment and sizing](page:guides/deployment-and-sizing).

## Next to another workload: the load test

The study planned for one machine of 30 cores and 12 GB that translates while another, processor-heavy workload runs on the same machine. In the load test, that neighbour ran in its own container of 20 cores and 8 GB in six configurations, each keeping a different number of cores busy, while translation kept translating timed segments with OPUS-MT on its own 8 cores.

| Neighbour | Cores busy by the neighbour | Memory of the neighbour (sampled) | Translation at the same time | Total with the 1.5 GB reserve |
|---|---|---|---|---|
| A (the configuration the study kept) | 9.0 | 5.0 GB | 200 words/s, 2.0 GB | 8.5 GB of 12 GB |
| B | 10.5 | 6.5 GB | 186 words/s, 2.1 GB | 10.1 GB of 12 GB |
| C | 9.2 | 5.1 GB | 228 words/s, 2.2 GB | 8.8 GB of 12 GB |
| D | 4.9 | 4.9 GB | 230 words/s, 2.1 GB | 8.5 GB of 12 GB |
| E | 17.7 | 6.7 GB | 124 words/s, 2.1 GB | 10.3 GB of 12 GB |
| F | 5.3 | 4.9 GB | 253 words/s, 2.0 GB | 8.4 GB of 12 GB |

The figures of the neighbour are given only as the context of the translation.

- Translation kept between 124 and 253 words per second depending on the neighbour beside it. It was slowest, 124 words per second, next to the configuration that kept 17.7 cores busy, and fastest, 253, next to one that kept 5.3 busy.
- Next to the configuration the study kept it translated 200 words per second with 2.0 GB sampled, and the whole machine used 8.5 GB of its 12 GB, counting the 1.5 GB kept for the rest of a deployment.
- With the peak of memory of translation, 2.7 GB, instead of the 2.0 GB sampled, the total is 9.2 GB of 12 GB.
- No row crossed the 12 GB of the machine at its sampled values. Real peaks are higher than sampled ones, so the rows of 10.1 GB and 10.3 GB are the closest to the limit.

### Machine time for 7,200 words

Translating 7,200 words into four languages is about 28,800 words. At the 201 words per second the study measured next to the neighbour it kept, that takes 28,800 ÷ 201 ÷ 60 = 2.4 minutes; alone, at 171 words per second, 2.8 minutes.
