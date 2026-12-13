---
title: Routes and models
summary: What a route is, how the engine chooses the route of each pair of languages, the models it ships with, what CTranslate2 and int8 are, the licence of each model and how the models get inside the image.
order: 30
---

The translation engine does not translate with one model for everything. It keeps a *catalogue*: a list of models and, for each pair of languages it translates, the *route* that says which model serves that pair. This page explains routes, the models the engine ships with, and how they are run.

## Routes

A route is four values:

| Field | Meaning | Example |
|---|---|---|
| `source` | The language it translates from | `es` |
| `target` | The language it translates into | `en` |
| `model` | The name of the model, in the catalogue, that translates the pair | `from_romance` |
| `score` | A number that says how well the model translates the pair, or `null` | `null` |

`GET /v1/routes` lists every route of the engine:

```json
{
  "items": [
    { "source": "en", "target": "es", "model": "to_romance", "score": null },
    { "source": "es", "target": "en", "model": "from_romance", "score": null }
  ]
}
```

`GET /v1/languages` gives the same information by language: each language with the languages it translates into.

When a request is planned, each piece takes the route from its own language into the target language. The routes used by each language of a request are listed in its `routes`, and the result of each language names them too.

Each route is one model: the engine never translates in two steps through a third language. The [route study](page:studies/routes) measured two-step routes and explains why.

## Scores and the best route

A routes file can give the same pair to several models, each with a score. The engine keeps one route per pair: the one with the highest score. A route without a score counts as 0, and when two routes have the same score the first one in the file is kept.

The score is the measure you choose, written the same way for every route: the engine only compares the numbers. The engine describes it as the score a route got on a fixed set of texts; the example in its code uses `55.9`. The built-in routes have no score (`null`), because each built-in choice gives every pair one route only. [Add your own models and routes](page:guides/add-your-own-models-and-routes) shows a routes file.

## The built-in models

`ENGINE_MODEL` chooses one of five built-in catalogues. The image of the engine is built with the models of that choice inside. [Reference: models](page:reference/models) gives every detail of each model.

| `ENGINE_MODEL` | Models | Languages |
|---|---|---|
| `opus-mt` (default) | OPUS-MT tc-bible-big, a pair of models | The 20 pairs of English, Spanish, French, Italian and Portuguese |
| `nllb-200-600m` | NLLB-200 distilled 600M | Every pair of the languages in `ENGINE_LANGUAGES` |
| `nllb-200-1.3b` | NLLB-200 distilled 1.3B | The same |
| `m2m100-418m` | M2M100 418M | The same |
| `m2m100-1.2b` | M2M100 1.2B | The same |

A sixth value, `fake`, runs a model without weights that writes each word with the target language in front (`en:hola`). It is meant for tests.

### OPUS-MT, a pair of models

OPUS-MT is a family of translation models published on Hugging Face by `Helsinki-NLP`. The engine uses two models of the "tc-bible-big" series:

| Name in the catalogue | Repository | Translates |
|---|---|---|
| `to_romance` | `Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc` | From German, English, French, Portuguese and Spanish into the Romance languages |
| `from_romance` | `Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa` | From the Romance languages into German, English, French, Portuguese and Spanish |

Between Spanish, French and Portuguese both models can translate; the catalogue gives each pair to one of them. The model is told the target language by a tag in front of the text, such as `>>spa<<` for Spanish.

| From \ into | `en` | `es` | `fr` | `it` | `pt` |
|---|---|---|---|---|---|
| `en` | | `to_romance` | `to_romance` | `to_romance` | `to_romance` |
| `es` | `from_romance` | | `to_romance` | `to_romance` | `to_romance` |
| `fr` | `from_romance` | `from_romance` | | `to_romance` | `to_romance` |
| `it` | `from_romance` | `from_romance` | `from_romance` | | `from_romance` |
| `pt` | `from_romance` | `to_romance` | `to_romance` | `to_romance` | |

OPUS-MT is the only built-in model that gives back its *attention*: which words of the original it looked at while it wrote each translated word. The engine uses it to share a translated sentence among subtitle segments; see [Segments and alignment](page:concepts/segments-and-alignment).

### NLLB-200 and M2M100, many-to-many models

NLLB-200 and M2M100 are *many-to-many* models: one model translates between any two of its languages. Their repositories on Hugging Face belong to `facebook`. NLLB-200 knows 200 languages and M2M100 100.

With one of them, `ENGINE_LANGUAGES` lists the languages to translate between (`en,es,fr,it,pt` by default), and the catalogue has a route for every ordered pair of them: 20 routes for five languages, 30 for six. The engine gives the model the source language through its tokenizer and the target language as the first word of the translation.

These models do not give back their attention. A translated sentence is shared among its segments by length.

## How the models are run

| Term | Meaning |
|---|---|
| CTranslate2 | A library that runs translation models fast on processors. Every built-in model runs with it |
| int8 | The weights are stored as 8-bit whole numbers instead of 32-bit decimal numbers. This *quantisation* takes less memory and runs faster. The engine loads every model with `compute_type` `int8` on the processor |
| Tokenizer | The part of a model that cuts a text into *tokens*, the pieces of words the model reads and writes |
| Beam | The number of alternative translations a model keeps open while it writes. The engine uses a beam of 4 |

Every translation is at most 256 tokens long. Longer texts are cut into pieces of at most 220 characters before they reach the model, and the translated pieces are joined again.

The pieces of one call are translated together in *batches*. The size of a batch is counted in tokens: 2048 for OPUS-MT, 1024 for NLLB-200 600M and M2M100 418M, 512 for NLLB-200 1.3B and M2M100 1.2B, unless `ENGINE_BATCH_TOKENS` sets another value for every model.

## Models inside the image

The weights of the models are put inside the engine image when it is built, so the engine never downloads anything while it works:

- The OPUS-MT models are downloaded from their repositories at an exact revision and converted to CTranslate2 with int8 weights, keeping the attention of layer 4 of the decoder for alignment.
- The NLLB-200 and M2M100 models are downloaded already converted to CTranslate2 with int8 weights, from repositories that publish such conversions, with the tokenizer from the repository of the original model. Both are fixed at an exact revision.

Each model lives in its own folder under `MODEL_DIR` (`/models` in the image), with a mark of the revision it holds. A folder that already holds the right revision is used as it is and nothing is asked of the network. To change the model, build the image again; see [Choose a model](page:guides/choose-a-model).

## Licences

| Model | Licence |
|---|---|
| OPUS-MT tc-bible-big | Apache-2.0 |
| NLLB-200 (600M and 1.3B) | CC BY-NC 4.0: not for commercial use |
| M2M100 (418M and 1.2B) | MIT |

> [!WARNING]
> NLLB-200 is licensed CC BY-NC 4.0: it may not be used for commercial purposes. Check the licence of every model you put in the engine, including the models of a routes file of your own.

The service itself is licensed Apache-2.0.
