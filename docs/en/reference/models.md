---
title: Models
summary: Every model the engine knows, with its repositories and exact revisions, how it is run, its languages, its licence, the memory and batch the engine plans for it and the figures measured by the study and inside the engine.
order: 50
---

The library of the engine (`engine/translation_engine/library.py`) holds the models it can run without a routes file. `ENGINE_MODEL` picks one of its entries. This page describes each entry.

Three sets of figures appear on this page, each measured differently:

- **Planned**: the figures of the library, with which the engine plans its slots. They are not measurements.
- **Study**: measured by the [study](page:studies/overview) on a workstation with an Intel Core i9-14900KF and no graphics card, the translation limited to 8 cores, between English, Spanish, French, Italian and Portuguese (20 directions). COMET, chrF++ and BLEU on the same 30 sentences per direction of the FLoRes-200 test set; speed over every sentence the engine translated, whose number is given; peak memory of the process.
- **Check in the engine**: the models of the library run inside this engine with their real weights, on 4 cores. Every model loaded and translated sentences in Spanish, English, French, Italian, Portuguese and German correctly; the memory is that in use after the check, and each model loaded in 4 to 7 seconds from its folder.

## Summary

| `ENGINE_MODEL` | Models | Languages | Licence | COMET (study) | Words per second (study) |
|---|---|---|---|---|---|
| `opus-mt` | `to_romance`, `from_romance` | The 20 pairs of `en`, `es`, `fr`, `it`, `pt` | Apache-2.0 | 87.4 | 171 |
| `nllb-200-600m` | `nllb-200-600m` | Every pair of `ENGINE_LANGUAGES` | CC BY-NC 4.0: not for commercial use | 86.4 | 69 |
| `nllb-200-1.3b` | `nllb-200-1.3b` | Every pair of `ENGINE_LANGUAGES` | CC BY-NC 4.0: not for commercial use | 87.2 | 14 |
| `m2m100-418m` | `m2m100-418m` | Every pair of `ENGINE_LANGUAGES` | MIT | 84.7 | 68 |
| `m2m100-1.2b` | `m2m100-1.2b` | Every pair of `ENGINE_LANGUAGES` | MIT | 86.5 | 14 |
| `fake` | `fake` | The 20 pairs of `en`, `es`, `fr`, `it`, `pt` | | | |

## `opus-mt`

The default. Two OPUS-MT models of the "tc-bible-big" series, published on Hugging Face by `Helsinki-NLP`, between them covering the 20 pairs of English, Spanish, French, Italian and Portuguese.

| | `to_romance` | `from_romance` |
|---|---|---|
| Translates | From German, English, French, Portuguese and Spanish into the Romance languages | From the Romance languages into German, English, French, Portuguese and Spanish |
| Repository | `Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc` | `Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa` |
| Revision | `1159ef376d48fd8d4a11b88917e7a8a1022beb6f` | `4bcdcc2580bef62cae46ec574655c22219f3aaf3` |
| Tokenizer | From the same repository and revision | From the same repository and revision |
| Tags of the target language | `en` `eng`, `es` `spa`, `fr` `fra`, `it` `ita`, `pt` `por`, `de` `deu` | The same |
| Routes | `en` into `es`, `fr`, `it`, `pt`; `es` into `fr`, `it`, `pt`; `fr` into `it`, `pt`; `pt` into `es`, `fr`, `it` | Every language into `en`; `fr` into `es`; `it` into `es`, `fr`, `pt` |

| Item | Value |
|---|---|
| Adapter | `opus-mt` |
| Runtime | CTranslate2 on the processor, int8 weights, converted when the image is built, with the attention of decoder layer 4 averaged over its heads |
| Alignment of segments | By attention |
| Planned memory | 768 MiB of weights per model, 1536 MiB for the two; 512 MiB per translation at once |
| Batch | 2048 tokens |
| Scores of the built-in routes | None (`null`) |
| Licence | Apache-2.0 |

| Study | Value |
|---|---|
| COMET | 87.4; worst direction Spanish into French, 85.5 |
| chrF++ | 57.9 |
| BLEU | 32.9 |
| Words per second | 171, over 200 sentences per direction |
| Minutes for 1 hour of video into 4 languages | 2.8 |
| Peak memory | 2.6 GB (2,652 MB) |
| Model load | 7.8 s |

Check in the engine: 0.67 GiB in use for the two models.

## `nllb-200-600m`

NLLB-200 distilled 600M, a many-to-many model of 200 languages. The weights come already converted to CTranslate2 with int8 weights from one repository, and the tokenizer from the repository of the original model.

| Item | Value |
|---|---|
| Adapter and scheme | `multilingual`, `nllb` |
| Weights | `JustFrederik/nllb-200-distilled-600M-ct2-int8`, revision `302d78f00e6fdb50a1064059df7c392b735e9d05` |
| Tokenizer | `facebook/nllb-200-distilled-600M`, revision `f8d333a098d19b4fd9a8b18f94170487ad3f821d` |
| Runtime | CTranslate2 on the processor, int8 weights |
| Languages | Every pair of `ENGINE_LANGUAGES`. The engine knows the NLLB code of 38 languages; others need `tags` in a routes file |
| Alignment of segments | By length |
| Planned memory | 768 MiB of weights; 640 MiB per translation at once |
| Batch | 1024 tokens |
| Licence | CC BY-NC 4.0: not for commercial use |

| Study | Value |
|---|---|
| COMET | 86.4; worst direction Spanish into French, 84.1 |
| chrF++ | 55.9 |
| BLEU | 31.2 |
| Words per second | 69, over 200 sentences per direction |
| Minutes for 1 hour of video into 4 languages | 7.0 |
| Peak memory | 3.3 GB (3,375 MB) |
| Model load | 6.64 s |

Check in the engine: 0.97 GiB in use.

## `nllb-200-1.3b`

NLLB-200 distilled 1.3B, the larger version of the same model.

| Item | Value |
|---|---|
| Adapter and scheme | `multilingual`, `nllb` |
| Weights | `OpenNMT/nllb-200-distilled-1.3B-ct2-int8`, revision `70f572adafa4794890ce7826156a4209717855af` |
| Tokenizer | `facebook/nllb-200-distilled-1.3B`, revision `7be3e24664b38ce1cac29b8aeed6911aa0cf0576` |
| Runtime | CTranslate2 on the processor, int8 weights |
| Languages | Every pair of `ENGINE_LANGUAGES`, as for NLLB-200 600M |
| Alignment of segments | By length |
| Planned memory | 1536 MiB of weights; 768 MiB per translation at once |
| Batch | 512 tokens |
| Licence | CC BY-NC 4.0: not for commercial use |

| Study | Value |
|---|---|
| COMET | 87.2; worst direction Spanish into French, 85.3 |
| chrF++ | 57.6 |
| BLEU | 32.2 |
| Words per second | 14, over 30 sentences per direction |
| Minutes for 1 hour of video into 4 languages | 33.1 |
| Peak memory | 2.8 GB (2,850 MB) |
| Model load | 7.15 s |

Check in the engine: 1.68 GiB in use.

## `m2m100-418m`

M2M100 418M, a many-to-many model of 100 languages.

| Item | Value |
|---|---|
| Adapter and scheme | `multilingual`, `m2m100` |
| Weights | `jncraton/m2m100_418M-ct2-int8`, revision `7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0` |
| Tokenizer | `facebook/m2m100_418M`, revision `55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636` |
| Runtime | CTranslate2 on the processor, int8 weights |
| Languages | Every pair of `ENGINE_LANGUAGES`, among the 100 codes of M2M100 listed in [Choose a model](page:guides/choose-a-model) |
| Alignment of segments | By length |
| Planned memory | 640 MiB of weights; 640 MiB per translation at once |
| Batch | 1024 tokens |
| Licence | MIT |

| Study | Value |
|---|---|
| COMET | 84.7; worst direction Spanish into French, 82.2 |
| chrF++ | 54.1 |
| BLEU | 27.5 |
| Words per second | 68, over 200 sentences per direction |
| Minutes for 1 hour of video into 4 languages | 7.0 |
| Peak memory | 2.7 GB (2,801 MB) |
| Model load | 7.27 s |

Check in the engine: 0.65 GiB in use.

## `m2m100-1.2b`

M2M100 1.2B, the larger version of the same model.

| Item | Value |
|---|---|
| Adapter and scheme | `multilingual`, `m2m100` |
| Weights | `jncraton/m2m100_1.2B-ct2-int8`, revision `e50078df6be13a88592b70ea42f4d74c2082e448` |
| Tokenizer | `facebook/m2m100_1.2B`, revision `7b36184180524c1a1bbfa37f120a608046250b98` |
| Runtime | CTranslate2 on the processor, int8 weights |
| Languages | Every pair of `ENGINE_LANGUAGES`, among the 100 codes of M2M100 |
| Alignment of segments | By length |
| Planned memory | 1408 MiB of weights; 768 MiB per translation at once |
| Batch | 512 tokens |
| Licence | MIT |

| Study | Value |
|---|---|
| COMET | 86.5; worst direction Italian into French, 83.9 |
| chrF++ | 55.9 |
| BLEU | 30.2 |
| Words per second | 14, over 30 sentences per direction |
| Minutes for 1 hour of video into 4 languages | 34.5 |
| Peak memory | 2.5 GB (2,551 MB) |
| Model load | 6.14 s |

Check in the engine: 1.37 GiB in use.

## `fake`

A model without weights, for tests and for trying the service without models. It writes each word with the target language in front (`es:hola`), so that a test can see which words went where, and gives back an attention that matches each word with itself. A text that contains `LOOP` comes out as a broken loop unless repetition is forbidden, which lets the tests exercise the handling of broken translations.

| Item | Value |
|---|---|
| Adapter | `fake` |
| Routes | The 20 pairs of `en`, `es`, `fr`, `it`, `pt`, each with the score 1.0 |
| Planned memory | None |

`ENGINE_MODEL=fake` runs it even when a routes file is set. The repository measured the overhead of the control plane with it; see [Deployment and sizing](page:guides/deployment-and-sizing).

## Settings common to every model

| Setting | Value |
|---|---|
| Device | The processor (`cpu`) |
| Weights | int8 (`compute_type` `int8`) |
| Beam | 4 |
| Longest translation | 256 tokens |
| Longest piece given to the model | 220 characters; longer texts are cut and joined again |
| Retranslation of a broken result | Once, forbidding any run of 3 tokens to repeat |
| Threads | `inter_threads` equal to the slots of the engine, `intra_threads` equal to its threads per slot |
