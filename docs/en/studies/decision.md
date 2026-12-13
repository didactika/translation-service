---
title: Decision
summary: The configuration the study chose for translation and why, what it costs in memory and machine time, the alternatives it left open, and which value of ENGINE_MODEL corresponds to each engine of the study.
order: 60
---

This page closes the section. It states the configuration that follows from the study, what it costs, what was left as an alternative, and how each engine of the study appears in the service.

Every figure of the study was measured as the [Overview of the study](page:studies/overview) describes: a workstation with an Intel Core i9-14900KF processor and no graphics card, the translation in a container of 8 cores and 4 GB without swap, in the 20 directions between English, Spanish, French, Italian and Portuguese. Quality is COMET and chrF++, from 0 to 100, on the same 30 sentences per direction of the FLoRes-200 test set; speed is words per second over every sentence an engine translated; memory is the peak of the process, sampled every 0.2 seconds.

## The configuration chosen

| Aspect | Choice of the study | Page |
|---|---|---|
| Model | OPUS-MT tc-bible-big, two models: one into the Romance languages and one from them. Apache 2.0 licence | [Translation engines](page:studies/translation-engines) |
| Runtime | CTranslate2 on the processor, int8 weights, sentences given in batches | [Translation engines](page:studies/translation-engines) |
| Cores | 8 | [Workers and batches](page:studies/workers-and-batches) |
| Container | 4 GB, without swap; measured peak 2.7 GB | [Workers and batches](page:studies/workers-and-batches) |
| Routes | Straight; a route in two steps led in 4 of 20 directions by less than one point of chrF++, which the study calls not conclusive | [Routes](page:studies/routes) |
| Subtitle segments | Shared by the attention of the model, which cut the words placed outside their segment from 3.88 % to 1.43 % on real recordings | [Segment alignment](page:studies/segment-alignment) |
| Translations at once | Several, with few threads each: 4 × 2 threads with batches of 512 tokens translated an hour of subtitles into four languages in 50.6 seconds with 1.94 GB | [Workers and batches](page:studies/workers-and-batches) |

## What it gives

| Measure | Setup in use before the study: Argos Translate, one sentence at a time | Chosen: OPUS-MT |
|---|---|---|
| COMET | 84.8 | 87.4 |
| chrF++ | 55.2 | 57.9 |
| BLEU | 28.2 | 32.9 |
| Words per second | 8 | 171 |
| Minutes for 1 hour of video into 4 languages | 60.0 | 2.8 |
| Peak memory | 1.6 GB | 2.6 GB |
| Words per second next to the recommended transcription, in the load test | Not measured | 200 |

OPUS-MT gains 2.6 points of COMET over the setup in use before the study and translates about twenty times as fast. An hour of video goes into four languages in 2.8 minutes instead of an hour.

## Why

- **Quality.** Its COMET, 87.4, is 0.3 points below the best engine measured, SalamandraTA 2B (87.7), and 0.2 above the best many-to-many model, NLLB-200 1.3B (87.2). Differences of less than one point are not conclusive: OPUS-MT translates as well as the best.
- **Speed.** It translates 171 words per second, about nine times as fast as SalamandraTA 2B and twelve times as fast as NLLB-200 1.3B.
- **Memory.** Its peak, 2.6 GB, fits in the container of 4 GB, and next to the transcription the whole machine stays within its 12 GB.
- **Subtitles.** It gives back its attention, which lets the service keep each translated word in its own segment.
- **Licence.** Apache 2.0. NLLB-200, the best many-to-many model, is licensed CC BY-NC 4.0, which does not allow commercial use.

## What it costs

### Memory

| Part | Memory |
|---|---|
| Translation, peak counted by the decision | 2.7 GB |
| Translation, sampled in the load test next to the recommended transcription | 2.0 GB |
| Transcription, sampled in the load test | 5.0 GB |
| Kept for the rest of a deployment | 1.5 GB |
| Total with the peak of translation | 9.2 GB of 12 GB |
| Total in the load test, sampled | 8.5 GB of 12 GB |

The two totals differ only in the figure used for translation: its peak, 2.7 GB, or its sampled memory in the load test, 2.0 GB.

### Machine time

| Step | Time per hour of video |
|---|---|
| Translation into four languages alone, at 171 words per second | 2.8 minutes |
| Translation into four languages next to the transcription, at the study's 201 words per second | 2.4 minutes |
| Translation with the setup in use before the study, at 8 words per second | 60 minutes |

## Alternatives the study left open

None of these was chosen. Each answers a different constraint.

| Alternative | What it gives | Why it was not chosen |
|---|---|---|
| SalamandraTA 2B, a language model quantised to Q4 | COMET 87.7, the highest | 18 words per second, about nine times slower than OPUS-MT, for a difference that is not conclusive |
| TranslateGemma 4B, a language model quantised to Q4 | COMET 87.6 | 9 words per second, about nineteen times slower, and 4.3 GB |
| Argos Translate in batches | The same quality as before (COMET 84.8) at 308 words per second instead of 8, with 2.2 GB | The cheapest change, but 2.6 points of COMET below OPUS-MT |

## From the study to ENGINE_MODEL

The engine of the service ships five built-in models. `ENGINE_MODEL` names the one it runs. This table goes through every engine of the study and says whether it is in the engine and under which name.

| Engine in the study | Kind and runtime in the study | `ENGINE_MODEL` | Notes |
|---|---|---|---|
| OPUS-MT tc-bible-big, two models | Translation models, CTranslate2 int8 | `opus-mt` | The default. COMET 87.4, 171 words per second |
| NLLB-200 1.3B | Translation model, CTranslate2 | `nllb-200-1.3b` | For languages beyond the five. COMET 87.2, 14 words per second. CC BY-NC 4.0: not for commercial use |
| NLLB-200 600M | Translation model, CTranslate2 | `nllb-200-600m` | For languages beyond the five. COMET 86.4, 69 words per second. CC BY-NC 4.0: not for commercial use |
| M2M100 1.2B | Translation model, CTranslate2 | `m2m100-1.2b` | For languages beyond the five. COMET 86.5, 14 words per second. MIT |
| M2M100 418M | Translation model, CTranslate2 | `m2m100-418m` | For languages beyond the five. COMET 84.7, 68 words per second. MIT |
| SalamandraTA 2B | Language model, quantised to Q4 | Not included | As good as OPUS-MT and about nine times slower |
| TranslateGemma 4B | Language model, quantised to Q4 | Not included | As good as OPUS-MT, about nineteen times slower and with 4.3 GB |
| Hy-MT3 1.8B | Language model, quantised to Q4 | Not included | COMET 87.0 at 14 words per second: below OPUS-MT in quality and in speed |
| EuroLLM 1.7B | Language model, quantised to Q4 | Not included | COMET 86.6 at 22 words per second: below OPUS-MT in quality and in speed |
| Argos Translate, one sentence at a time | Argos (OpenNMT) | Not included | The setup in use before the study: COMET 84.8 at 8 words per second |
| Argos Translate, in batches | Argos | Not included | COMET 84.8 at 308 words per second: 2.6 points below OPUS-MT |
| Argos Translate, in batches, every model loaded | Argos | Not included | The same quality, 310 words per second, 4.9 GB |
| MADLAD-400 3B | Not completed | Not included | Ran out of memory |
| MiniTranslator 2B | Left out | Not included | Does not translate Portuguese or Italian |
| versorMT-EU10 | Left out | Not included | Needs a library of its own |
| VoxNexus-MT | Left out | Not included | Access is restricted |

The four many-to-many models are in the engine for languages that OPUS-MT does not translate. The study measured them only between the five languages; nothing is known from it about their quality in others. See [Choose a model](page:guides/choose-a-model).

A model that is not built in can still be run if one of the adapters of the engine handles it: OPUS-MT models, and NLLB-200 and M2M100 models already converted to CTranslate2. See [Add your own models and routes](page:guides/add-your-own-models-and-routes).

## Checked inside the engine

The models of the engine were also run inside it, with their real weights, on 4 cores. Every built-in model loaded in 4 to 7 seconds from its folder and translated sentences in Spanish, English, French, Italian, Portuguese and German correctly.

| `ENGINE_MODEL` | Memory in use after the check |
|---|---|
| `opus-mt` (two models) | 0.67 GiB |
| `nllb-200-600m` | 0.97 GiB |
| `nllb-200-1.3b` | 1.68 GiB |
| `m2m100-418m` | 0.65 GiB |
| `m2m100-1.2b` | 1.37 GiB |

The same check translated three subtitle segments with OPUS-MT, which shares a sentence among its segments by attention, and with NLLB-200 600M, which shares it by length; [Segments and alignment](page:concepts/segments-and-alignment) shows the difference.

## Where the service differs from the study

The service follows the decision, with these differences. None of them was measured by the study.

| Subject | Study | Service |
|---|---|---|
| Translations at once, threads and batch | 4 translations of 2 threads with batches of 512 tokens on 8 cores, among the findings behind the decision | By default the engine plans from the cores and memory of its container: at most 4 threads per slot, and the batch of each model, 2048 tokens for OPUS-MT. On 8 cores that is 2 slots of 4 threads. Set `ENGINE_SLOTS=4`, `ENGINE_THREADS_PER_SLOT=2` and `ENGINE_BATCH_TOKENS=512` to use the point of the study |
| Routes | Measured straight and in two steps | Straight only, one fixed model per direction for `opus-mt`; it matches the best straight route of the study in 19 of 20 directions |
| Sharing sentences among segments | Attention of decoder layer 4, with the head setting 16 and the settings `s`, `p` and `b` of the study | Attention of decoder layer 4 averaged over its heads, with a preference for cutting after punctuation; by length for NLLB-200 and M2M100 |
| What runs at once | One hour of subtitles, and test sentences | Blocks of at most `BLOCK_UNITS` pieces of one request and one language |
| Other languages | Not measured | NLLB-200 and M2M100 for any pair of the languages in `ENGINE_LANGUAGES`, or a routes file that mixes models |

## Before relying on these figures

The limits of the study apply to this decision: five languages, 30 sentences per direction for quality, processors only, one test machine whose cores are faster than those of the machine the study planned for, sampled memory. They are described in [Overview of the study](page:studies/overview). The order between the engines holds on another machine; the absolute speeds do not. Measure your own machine before fixing the slots and the threads by hand.
