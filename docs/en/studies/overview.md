---
title: Overview of the study
summary: Why the study behind the default model and settings of the service was made, the machine and the sentences it used, what each of its numbers means, its limits and a summary of its results.
order: 10
---

The default model of the service, the way it shares translated sentences among timed segments, and the way it uses the processor were not chosen by intuition. They come from one study that compared translation engines on processors, without a graphics card, as part of a larger study of several processing workloads on processors. This section presents the translation part: what was measured, how, every figure it produced and the configuration the service uses by default as a result.

This page explains the conditions and the vocabulary that the other pages of the section use.

## Why the study was made

The service has to translate on machines without a graphics card and with a fixed amount of memory, next to other workloads that share the same machine. Before the study, translation used Argos Translate, one sentence at a time; these pages call that configuration the *setup in use before the study*. The study set out to answer these questions:

| Question | Page |
|---|---|
| Which engine translates best in the time and memory available, and whether a language model beats a translation model | [Translation engines](page:studies/translation-engines) |
| Whether translating in two steps through a third language beats translating straight | [Routes](page:studies/routes) |
| How to share a translated sentence among the timed segments it came from | [Segment alignment](page:studies/segment-alignment) |
| How many translations to run at once, with how many threads and how large a batch, and how translation behaves next to another workload | [Workers and batches](page:studies/workers-and-batches) |
| How the engine of the service uses 8 cores and 3.5 GiB: slots and threads, batches, memory, idle threads and the worker | [Efficiency of the engine](page:studies/engine-efficiency) |
| What configuration follows from all of it, and how it maps to this service | [Recommended configuration](page:studies/recommended-configuration) |

An *engine*, on these pages, is a model run in a given way: the same model with another runtime or other settings is another engine.

## The machine

| Item | Value |
|---|---|
| Processor | Intel Core i9-14900KF, 32 threads |
| Memory | 64 GB |
| Graphics card | None used |
| System | Docker on WSL2 |
| Container of the translation | 8 cores (cores 20 to 27), 4 GB, without swap |
| Container of another processor-heavy workload, running at the same time in the load test | 20 cores (cores 0 to 19), 8 GB, without swap |
| Cores left free | 2, for downloads and auxiliary work |
| Memory kept apart for the rest of a deployment (APIs, queues, databases) | 1.5 GB |

The limits of the containers are not those of the test machine. They are those of the machine the study planned for: 30 cores, 12 GB of memory and no graphics card. Every translation engine ran with 8 threads, unless a table says otherwise.

## The sentences

| Set | Size | Used for |
|---|---|---|
| FLoRes-200 test sentences (the `devtest` part), with human translations | The same 30 sentences per direction for every engine, 600 per engine | Quality: chrF++, COMET and BLEU of every engine |
| The same set, more sentences | 200 or 30 sentences per direction, depending on the engine | Speed of each engine, over every sentence it translated |
| The same set | 400 sentences per direction | The study of routes |
| A real set of timed segments | 1,960 pieces in 828 groups | Segment alignment |
| The timed segments of the public FLEURS set | 1,092 pieces in 460 groups | Segment alignment |
| A Spanish test set of timed segments spanning one hour | 791 segments, 9,163 words | Workers and batches |
| Timed segments translated while another workload kept the other cores busy | Six configurations of the other workload | The load test |

A *direction* is an ordered pair of languages, such as Spanish into English. Between English, Spanish, French, Italian and Portuguese there are 20 directions.

## What each number means

| Number | Unit | How the study computed it |
|---|---|---|
| chrF++ | 0 to 100 | How many characters and words of the translation match the human translation, computed with the `sacrebleu` library as chrF with word order 2. Higher is better |
| COMET | 0 to 100 | A score given by a model trained on human judgements of translations (`wmt22-comet-da`), from the original sentence, the translation and the human translation. Higher is better |
| BLEU | 0 to 100 | How many runs of words of the translation appear in the human translation, computed with `sacrebleu`. Higher is better |
| Words per second | words/s | The words of the sentences translated, divided by the seconds the engine took |
| Minutes for 7,200 words into 4 languages | minutes | A reference content of 7,200 words; into four languages that is 28,800 words. Minutes = 28,800 ÷ words per second ÷ 60 |
| Peak memory | MB or GB | The highest resident memory of the process, or of all its processes for a runtime that works as a server, sampled every 0.2 seconds. GB is MB divided by 1024 |
| Model load | seconds | Time to load the model in memory, measured apart from the translation |
| Worst direction | COMET | The direction where an engine had its lowest COMET |
| Share of resamples above the leader | 0 to 1 | For the study of routes: the sentences were drawn again at random 1,000 times, and this is the share of those draws in which a route got more chrF++ per sentence than the best route of its direction. It is not a share of sentences |
| Words outside their segment | % | For segment alignment: the share of the words of a translation placed in a segment other than their own |
| F1 of the cuts | % | For segment alignment: how well the cuts between segments match the right ones, missing and wrong cuts combined in one figure; 100 % is perfect |

The study treats a difference of less than one point as not conclusive.

## Summary of the results

<img src="asset:study-translation-engines-en.svg" alt="Quality, speed and peak memory of each translation engine in its best measured setting" width="1032" height="424" />

*Each engine in its best measured setting, on the test machine with 8 cores and no graphics card. COMET on the same 30 sentences per direction in the 20 directions between English, Spanish, French, Italian and Portuguese; speed over every sentence each engine translated. The quality axis starts at 84. The first row is the default of the service; the last, the setup in use before the study.*

The first table compares the default configuration of the service with the setup in use before the study. Both were measured with 8 threads, in the container of 8 cores and 4 GB.

| | Setup in use before the study | Default |
|---|---|---|
| Engine | Argos Translate, one sentence at a time | OPUS-MT tc-bible-big, two models, CTranslate2 with int8 weights, in batches |
| COMET | 84.8 | 87.4 |
| chrF++ | 55.2 | 57.9 |
| BLEU | 28.2 | 32.9 |
| Words per second | 8 | 171 |
| Minutes for 7,200 words into 4 languages | 60.0 | 2.8 |
| Peak memory | 1.6 GB | 2.6 GB |
| Licence | MIT / CC0 | Apache 2.0 |

The second table gives the answer to each question, with the page that holds the figures.

| Question | Result | Default of the service | Page |
|---|---|---|---|
| Engine | Of the twelve engines that completed, OPUS-MT was within 0.3 COMET points of the best (87.4 against 87.7 for SalamandraTA 2B) and by far the fastest among those of similar quality (171 words per second) | OPUS-MT is the default model | [Translation engines](page:studies/translation-engines) |
| Language models | SalamandraTA 2B (COMET 87.7) and TranslateGemma 4B (87.6) match OPUS-MT (87.4) and are 9 to 19 times slower | Not used | [Translation engines](page:studies/translation-engines) |
| Routes | A route in two steps had the highest chrF++ in 4 of the 20 directions, by less than one point, which the study itself calls not conclusive. In the other 16 the straight route led | One model per pair, straight | [Routes](page:studies/routes) |
| Segment alignment | With the attention of the model, the words placed outside their own segment fell from 3.88 % to 1.43 % on the real set of timed segments | Sentences are shared among segments by attention | [Segment alignment](page:studies/segment-alignment) |
| Workers | Four translations at once with 2 threads each and batches of 512 tokens translated one hour of timed segments into four languages in 50.6 seconds with 1.94 GB, against 108.4 seconds and 2.23 GB with one translation of 8 threads | Several translations at once, few threads each | [Workers and batches](page:studies/workers-and-batches) |
| Load test | Next to another processor-heavy workload, translation kept 200 words per second with 2.0 GB sampled | Translation fits next to another workload on the same machine | [Workers and batches](page:studies/workers-and-batches) |

## Limits of the study

- **Five languages.** Only the 20 directions between English, Spanish, French, Italian and Portuguese were measured. Nothing is known from the study about other languages, including those a many-to-many model accepts.
- **Small samples for quality.** Quality comes from 30 sentences per direction. Differences of less than one point are not conclusive.
- **Different samples for speed.** Speed was measured over 200 sentences per direction for some engines and over 30 for others.
- **Processors only.** No figure applies to a machine with a graphics card.
- **The test machine.** Its cores are faster than those of the machine the study planned for, and they are of two kinds. Absolute speeds will differ on another machine; the order between the engines does not.
- **Sampled memory.** Memory was sampled every 0.2 seconds, so short peaks escape. The study does not recommend a configuration whose memory comes within 1.5 GB of the limit of its container.
- **Peaks above the container.** Some peaks are above the 4 GB of the translation container: TranslateGemma 4B (4.3 GB), Argos Translate with every model loaded (4.9 GB) and four translations at once with batches of 2048 tokens (6.15 GB). Their results record no failure for lack of memory.
- **Incomplete COMET for routes.** In the study of routes, COMET was computed only for some routes; the comparison of routes rests on chrF++.
