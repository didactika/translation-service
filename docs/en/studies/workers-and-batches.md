---
title: Workers and batches
summary: How many translations to run at once, with how many threads and how large a batch, measured on one hour of subtitles into four languages, what it means for sizing the engine, and how translation behaved next to transcription in the load test.
order: 50
---

A machine with several cores can run one translation with many threads, or several translations at once with fewer threads each. Each translation also gives the model its sentences in *batches*, whose size is counted in *tokens*, the pieces of words a model reads. This page gives the study that measured both, and the load test in which translation ran next to transcription.

## What was measured

| Condition | Value |
|---|---|
| Content | One hour of Spanish subtitles: 791 segments, 9,163 words |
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

## Next to transcription: the load test

The study planned for one machine of 30 cores and 12 GB that transcribes and translates at the same time. In the load test, ten full real recordings of lessons, about 4.3 hours, were queued for transcription on 20 cores, while translation kept translating subtitles on its own 8 cores. Each row is one configuration of the transcription; in the recommended one, translation ran with OPUS-MT.

| Transcription configuration | Hours of video transcribed per hour | Queue of 10 recordings | Memory of the transcription (sampled), cores busy | Translation at the same time | Total with the 1.5 GB reserve |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, batches of 4 sorted, 3 recordings × 6 threads (recommended) | 38.8× | 6.6 min | 5.0 GB, 9.0 cores | 200 words/s, 2.0 GB | 8.5 GB of 12 GB |
| Cohere Transcribe 2.0 nano, batches of 8 sorted, 3 × 6 | 46.1× | 5.5 min | 6.5 GB, 10.5 cores | 186 words/s, 2.1 GB | 10.1 GB of 12 GB |
| Cohere Transcribe 2.0 nano, batches of 4 unsorted, 3 × 6 | 30.9× | 8.3 min | 5.1 GB, 9.2 cores | 228 words/s, 2.2 GB | 8.8 GB of 12 GB |
| Rust runtime, 5-minute windows, 1 × 8 | 25.8× | 9.9 min | 4.9 GB, 4.9 cores | 230 words/s, 2.1 GB | 8.5 GB of 12 GB |
| llama.cpp GGUF Q8, 5 × 4 | 24.8× | 10.3 min | 6.7 GB, 17.7 cores | 124 words/s, 2.1 GB | 10.3 GB of 12 GB |
| Rust runtime, 5-minute windows, 1 × 20 | 20.4× | 12.5 min | 4.9 GB, 5.3 cores | 253 words/s, 2.0 GB | 8.4 GB of 12 GB |

*Hours of video transcribed per hour*, written `×`, is the hours of audio transcribed per hour of clock. The transcription figures belong to the speech study and are given here only as the context of the translation.

- Translation kept between 124 and 253 words per second depending on the transcription beside it. It was slowest, 124 words per second, next to the configuration that kept 17.7 cores busy, and fastest, 253, next to one that kept 5.3 busy.
- Next to the recommended transcription it translated 200 words per second with 2.0 GB sampled, and the whole machine used 8.5 GB of its 12 GB, counting the 1.5 GB kept for the rest of a deployment.
- With the peak of memory the decision counts for translation, 2.7 GB, instead of the 2.0 GB sampled, the total is 9.2 GB of 12 GB.
- No row crossed the 12 GB of the machine at its sampled values. Real peaks are higher than sampled ones, so the rows of 10.1 GB and 10.3 GB are the closest to the limit.

### Machine time per hour of video

Transcription and translation use different cores and run together, so a queue advances at the pace of the slower of the two.

| Step | Time per hour of video |
|---|---|
| Transcription, recommended configuration, 38.8× | 60 ÷ 38.8 = 1.55 minutes |
| Translation into four languages: about 28,800 words; at the study's 201 words per second it translates 25 hours of video per hour | 60 ÷ 25 = 2.4 minutes |

The queue of ten recordings, about 4.3 hours, took 6.6 minutes with the recommended transcription.
