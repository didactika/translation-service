---
title: Translation engines
summary: Every translation engine the study measured, with its quality, speed, memory and licence, its quality in each of the 20 directions, the engines that failed or were left out, and how language models compare with translation models.
order: 20
---

![Quality, speed and peak memory of each translation engine in its best measured setting](asset:study-translation-engines-en.svg)

*Each engine in its best measured setting, on the test machine with 8 cores and no graphics card. COMET on the same 30 sentences per direction in the 20 directions between English, Spanish, French, Italian and Portuguese; speed over every sentence each engine translated. The quality axis starts at 84. The first row is the default of the service; the last, the setup in use before the study.*

This page gives every figure the study measured on translation engines. An *engine* is a model run in a given way: the same model with another runtime or other settings counts as another engine.

## How the engines were measured

| Condition | Value |
|---|---|
| Machine | A workstation with an Intel Core i9-14900KF processor, 64 GB of memory and no graphics card used |
| Container | The translation container of the study: 8 cores, 4 GB of memory, without swap. Two peaks of the table are above 4 GB, and their results record no failure for lack of memory |
| Threads | 8 for every engine |
| Directions | The 20 ordered pairs of English, Spanish, French, Italian and Portuguese |
| Quality | chrF++, COMET and BLEU against the human translations of the FLoRes-200 test sentences, on the same 30 sentences per direction for every engine: 600 sentences per engine |
| Speed | Words per second over every sentence the engine translated: 200 per direction for some engines, 30 for others |
| Memory | The highest resident memory of the process, sampled every 0.2 seconds |

*chrF++* measures how many characters and words of a translation match the human one; *COMET* is a score given by a model trained on human judgements; *BLEU* measures how many runs of words match. All three go from 0 to 100, and higher is better. The study treats differences of less than one point as not conclusive. [Overview of the study](page:studies/overview) explains every number.

## The engines

Two families were compared:

- **Translation models**, built to translate: OPUS-MT, NLLB-200, M2M100 and the models of Argos Translate. They ran with CTranslate2, a library that runs translation models fast on processors, or with Argos itself.
- **Language models**, models that write text one word after another and were used here to translate: SalamandraTA 2B, TranslateGemma 4B, Hy-MT3 1.8B and EuroLLM 1.7B. They ran *quantised* to Q4, their weights reduced to about 4 bits each to take less memory.

Ordered by chrF++:

| Engine | Kind and runtime | chrF++ | COMET | BLEU | Words per second | Minutes for 1 h of video into 4 languages | Peak memory | Licence |
|---|---|---|---|---|---|---|---|---|
| SalamandraTA 2B, Q4 | Language model (quantised) | 58.4 | 87.7 | 33.5 | 18 | 25.9 | 2.1 GB | Apache 2.0 |
| OPUS-MT tc-bible-big (two models) | CTranslate2, int8 | 57.9 | 87.4 | 32.9 | 171 | 2.8 | 2.6 GB | Apache 2.0 |
| NLLB-200 1.3B | CTranslate2 | 57.6 | 87.2 | 32.2 | 14 | 33.1 | 2.8 GB | CC BY-NC 4.0 (non-commercial) |
| Hy-MT3 1.8B, Q4 | Language model (quantised) | 57.0 | 87.0 | 30.2 | 14 | 33.6 | 2.0 GB | Apache 2.0 |
| EuroLLM 1.7B, Q4 | Language model (quantised) | 56.1 | 86.6 | 29.3 | 22 | 21.9 | 1.9 GB | Apache 2.0 |
| TranslateGemma 4B, Q4 | Language model (quantised) | 56.0 | 87.6 | 28.4 | 9 | 53.9 | 4.3 GB | Gemma |
| M2M100 1.2B | CTranslate2 | 55.9 | 86.5 | 30.2 | 14 | 34.5 | 2.5 GB | MIT |
| NLLB-200 600M | CTranslate2 | 55.9 | 86.4 | 31.2 | 69 | 7.0 | 3.3 GB | CC BY-NC 4.0 (non-commercial) |
| Argos Translate, sentence by sentence (setup in use before the study) | Argos (OpenNMT) | 55.2 | 84.8 | 28.2 | 8 | 60.0 | 1.6 GB | MIT / CC0 |
| Argos Translate, batched, all models loaded | Argos | 55.0 | 84.8 | 29.9 | 310 | 1.5 | 4.9 GB | MIT / CC0 |
| Argos Translate, batched | Argos | 55.0 | 84.8 | 29.9 | 308 | 1.6 | 2.2 GB | MIT / CC0 |
| M2M100 418M | CTranslate2 | 54.1 | 84.7 | 27.5 | 68 | 7.0 | 2.7 GB | MIT |

*Minutes for 1 hour of video into 4 languages* is 28,800 words, four times the 7,200 words the study takes an average recording to hold in an hour, divided by the words per second.

What the table shows:

- **OPUS-MT** has a COMET of 87.4, 0.3 points below the best, SalamandraTA 2B, and the second chrF++, 57.9. It translates 171 words per second, about nine times as fast as SalamandraTA 2B, and needs 2.8 minutes for an hour of video into four languages.
- **The language models** translate as well as the best translation models, within one point of COMET, but slowly: from 9 to 22 words per second.
- **NLLB-200 1.3B** is the best of the many-to-many models, with a COMET of 87.2, at 14 words per second. **NLLB-200 600M** is five times faster, 69 words per second, for 0.8 points less of COMET. Both are licensed CC BY-NC 4.0, which does not allow commercial use.
- **M2M100 1.2B** reaches 86.5 at 14 words per second; **M2M100 418M** has the lowest COMET of the table, 84.7, at 68 words per second.
- **Argos Translate**, one sentence at a time, the setup in use before the study, translates 8 words per second: an hour of video into four languages takes an hour. Given in batches, the same models translate 308 words per second with the same COMET, 84.8, and 2.2 GB of memory; with every model loaded at once, 310 words per second and 4.9 GB. Batching Argos was the cheapest change, but it stays 2.6 COMET points below OPUS-MT.

## The worst direction of each engine

The average hides the directions where an engine is weak. This table gives, for each engine, the direction with its lowest COMET.

| Engine | COMET | chrF++ | Worst direction by COMET | COMET in that direction |
|---|---|---|---|---|
| SalamandraTA 2B, Q4 | 87.7 | 58.4 | it → fr | 85.8 |
| TranslateGemma 4B, Q4 | 87.6 | 56.0 | es → fr | 85.2 |
| OPUS-MT tc-bible-big (two models) | 87.4 | 57.9 | es → fr | 85.5 |
| NLLB-200 1.3B | 87.2 | 57.6 | es → fr | 85.3 |
| Hy-MT3 1.8B, Q4 | 87.0 | 57.0 | pt → fr | 83.1 |
| EuroLLM 1.7B, Q4 | 86.6 | 56.1 | es → fr | 83.4 |
| M2M100 1.2B | 86.5 | 55.9 | it → fr | 83.9 |
| NLLB-200 600M | 86.4 | 55.9 | es → fr | 84.1 |
| Argos Translate, batched, all models loaded | 84.8 | 55.0 | it → fr | 80.9 |
| Argos Translate, batched | 84.8 | 55.0 | it → fr | 80.9 |
| Argos Translate, sentence by sentence (setup in use before the study) | 84.8 | 55.2 | es → fr | 81.0 |
| M2M100 418M | 84.7 | 54.1 | es → fr | 82.2 |

The worst direction of every engine is into French: Spanish into French for most, Italian or Portuguese into French for the others. OPUS-MT keeps 85.5 there.

## Quality in each direction

chrF++ of each engine in each direction, as stored in the result file of the engine. These figures cover every sentence of the file: 200 per direction for OPUS-MT, NLLB-200 600M, M2M100 418M and Argos in batches, 30 for the other engines. They are therefore not exactly the figures of the comparison above, which uses the same 30 sentences for every engine.

| Direction | OPUS-MT | SalamandraTA 2B | TranslateGemma 4B | NLLB-200 1.3B | Hy-MT3 1.8B | EuroLLM 1.7B | M2M100 1.2B | NLLB-200 600M | M2M100 418M | Argos, batched |
|---|---|---|---|---|---|---|---|---|---|---|
| es → pt | 54.61 | 55.43 | 53.7 | 54.34 | 53.17 | 51.54 | 53.05 | 53.62 | 51.96 | 52.02 |
| es → fr | 54.53 | 56.15 | 53.64 | 54.5 | 52.95 | 51.89 | 52.07 | 52.03 | 50.26 | 52.44 |
| es → it | 50.63 | 51.58 | 48.37 | 50.61 | 48.87 | 44.97 | 49.15 | 47.75 | 46.7 | 48.06 |
| es → en | 57.39 | 60.12 | 58.19 | 59.51 | 58.64 | 58.25 | 56.18 | 57.49 | 52.83 | 55.43 |
| pt → es | 52.85 | 53.11 | 53.8 | 50.97 | 51.69 | 51.22 | 52.17 | 52.18 | 51.1 | 50.71 |
| pt → fr | 61.48 | 60.08 | 57.17 | 58.55 | 58.88 | 59.06 | 59.42 | 59.27 | 58.28 | 58.96 |
| pt → it | 54.29 | 51.48 | 51.94 | 52.27 | 51.96 | 51.03 | 52.81 | 52.36 | 50.81 | 50.79 |
| pt → en | 71.67 | 70.23 | 64.07 | 72.74 | 69.06 | 68.63 | 68.22 | 69.52 | 65.72 | 69.26 |
| fr → es | 51.67 | 50.1 | 50.16 | 51.41 | 48.41 | 50.23 | 49.68 | 50.29 | 48.99 | 49.38 |
| fr → pt | 61.59 | 58.8 | 58.82 | 58.29 | 56.74 | 58.16 | 58.64 | 58.75 | 57.87 | 59.68 |
| fr → it | 53.49 | 52.03 | 49.72 | 50.86 | 50.67 | 47.98 | 49.6 | 50.82 | 50.66 | 50.84 |
| fr → en | 67.7 | 66.27 | 65.64 | 65.64 | 65.73 | 65.41 | 63.03 | 65.13 | 62.08 | 66.11 |
| it → es | 51.21 | 53.99 | 52.36 | 51.22 | 51.73 | 51.38 | 50.41 | 49.16 | 47.95 | 46.93 |
| it → pt | 56.9 | 56.57 | 54.72 | 55.24 | 55.91 | 55.59 | 55.91 | 54.3 | 53.6 | 53.91 |
| it → fr | 57.92 | 56.26 | 54.73 | 55.07 | 55.21 | 53.01 | 53.56 | 55.72 | 54 | 54.65 |
| it → en | 60.5 | 59.6 | 58.99 | 60.33 | 60.31 | 59.8 | 57.22 | 59.94 | 55.35 | 56.24 |
| en → es | 54.76 | 58.03 | 55.46 | 54.63 | 55.96 | 55.39 | 52.65 | 53.12 | 50.38 | 51.22 |
| en → pt | 71.87 | 73.01 | 64.93 | 69.93 | 73.51 | 69.27 | 67.8 | 69.02 | 65.12 | 68.9 |
| en → fr | 69.4 | 68.74 | 62.56 | 68.78 | 66 | 63.39 | 64.93 | 66.04 | 61.21 | 66.81 |
| en → it | 56.72 | 55.89 | 51.98 | 56.34 | 55.45 | 54.99 | 51.88 | 53.71 | 51.6 | 53.47 |

OPUS-MT has the highest chrF++ of the row in 11 of the 20 directions, and SalamandraTA 2B in 6. English into Portuguese is among the two best directions of every engine, and Spanish into Italian among the three worst.

## The result files

Each engine left one result file. This table gives what each file stores: how many sentences per direction it translated, with how many threads, its quality over all those sentences, its speed, the time to load the model, the peak of memory and whether it completed.

| Engine | Sentences per direction | Threads | chrF++ of the file | BLEU of the file | COMET of the file | Words per second | Model load (s) | Peak memory (MB) | Outcome |
|---|---|---|---|---|---|---|---|---|---|
| OPUS-MT tc-bible-big (two models) | 200 | 8 | 58.56 | 32.91 | 87.37 | 171.3 | 7.8 | 2652 | completed |
| Argos Translate, sentence by sentence (setup in use before the study) | 30 | 8 | 55.18 | 28.21 | 84.79 | 8 | 2.55 | 1669 | completed |
| Argos Translate, batched | 200 | 8 | 55.79 | 29.93 | 84.82 | 308.5 | 2.45 | 2206 | completed |
| Argos Translate, batched, all models loaded | 200 | 8 | 55.79 | 29.93 | 84.82 | 310.3 | 2.56 | 5029 | completed |
| NLLB-200 600M | 200 | 8 | 56.51 | 31.19 | 86.37 | 68.6 | 6.64 | 3375 | completed |
| NLLB-200 1.3B | 30 | 8 | 57.56 | 32.16 | 87.22 | 14.5 | 7.15 | 2850 | completed |
| M2M100 418M | 200 | 8 | 54.32 | 27.53 | 84.66 | 68.5 | 7.27 | 2801 | completed |
| M2M100 1.2B | 30 | 8 | 55.92 | 30.2 | 86.45 | 13.9 | 6.14 | 2551 | completed |
| SalamandraTA 2B, Q4 | 30 | 8 | 58.37 | 33.48 | 87.72 | 18.5 | 5.11 | 2141 | completed |
| TranslateGemma 4B, Q4 | 30 | 8 | 56.05 | 28.38 | 87.56 | 8.9 | 2.82 | 4433 | completed |
| EuroLLM 1.7B, Q4 | 30 | 8 | 56.06 | 29.27 | 86.56 | 21.9 | 3.93 | 1921 | completed |
| Hy-MT3 1.8B, Q4 | 30 | 8 | 57.04 | 30.21 | 86.98 | 14.3 | 4.82 | 2057 | completed |
| MADLAD-400 3B | — | — | — | — | — | — | — | — | not completed: out of memory |

The chrF++ of a file covers every sentence of the file. For the engines with 200 sentences per direction it differs from the chrF++ on the 30 common sentences of the comparison table; for the engines with 30 sentences per direction the two agree.

## Engines that failed or were left out

| Engine | What happened |
|---|---|
| MADLAD-400 3B | Did not complete: it ran out of memory |
| MiniTranslator 2B | Left out: it does not translate Portuguese or Italian |
| versorMT-EU10 | Left out: it needs a library of its own |
| VoxNexus-MT | Left out: its access is restricted |

## Language models against translation models

| | Best language model, SalamandraTA 2B | OPUS-MT |
|---|---|---|
| COMET | 87.7 | 87.4 |
| chrF++ | 58.4 | 57.9 |
| BLEU | 33.5 | 32.9 |
| Words per second | 18 | 171 |
| Minutes for 1 hour of video into 4 languages | 25.9 | 2.8 |
| Peak memory | 2.1 GB | 2.6 GB |
| Licence | Apache 2.0 | Apache 2.0 |

The difference in quality, 0.3 points of COMET and 0.5 of chrF++, is below one point and therefore not conclusive. The difference in speed is about nine times. TranslateGemma 4B, the second language model by COMET (87.6), translates 9 words per second, about nineteen times more slowly than OPUS-MT, and needs 4.3 GB.

None of the language models measured translates better than OPUS-MT in these five languages by a conclusive margin, and all of them are much slower. OPUS-MT is the default model; see [Recommended configuration](page:studies/recommended-configuration).

## Licences

| Licence | Engines |
|---|---|
| Apache 2.0 | OPUS-MT, SalamandraTA 2B, Hy-MT3 1.8B, EuroLLM 1.7B |
| MIT | M2M100 418M and 1.2B |
| MIT / CC0 | Argos Translate |
| CC BY-NC 4.0, not for commercial use | NLLB-200 600M and 1.3B |
| Gemma | TranslateGemma 4B |
