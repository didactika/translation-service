---
title: Add your own models and routes
summary: How to write a routes file that names your own models, mixes several models and gives each pair of languages to the model with the best score, and how to build the engine with it.
order: 90
---

The built-in choices of `ENGINE_MODEL` serve every pair with one model, or one pair of OPUS-MT models. A *routes file* replaces that choice: it lists the models of the engine and the route of each pair, and it can give the same pair to several models with a score, so that the best one serves it. This guide writes one and builds the engine with it.

## When to use a routes file

- To add languages to OPUS-MT with a many-to-many model, keeping OPUS-MT for its five languages.
- To use an OPUS-MT model or a converted NLLB-200 or M2M100 model that is not built in.
- To give a pair to the model that scored best on your own texts.
- To use a language of NLLB-200 whose code the engine does not know.

## The file

A routes file is JSON with two lists, `models` and `routes`:

```json
{
  "models": [
    {
      "name": "to_romance",
      "adapter": "opus-mt",
      "repository": "Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc",
      "revision": "1159ef376d48fd8d4a11b88917e7a8a1022beb6f",
      "tags": { "es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu" },
      "memory_mb": 384,
      "token_memory_kb": 400
    },
    {
      "name": "from_romance",
      "adapter": "opus-mt",
      "repository": "Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa",
      "revision": "4bcdcc2580bef62cae46ec574655c22219f3aaf3",
      "tags": { "es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu" },
      "memory_mb": 384,
      "token_memory_kb": 400
    },
    {
      "name": "m2m100-418m",
      "adapter": "multilingual",
      "scheme": "m2m100",
      "repository": "jncraton/m2m100_418M-ct2-int8",
      "revision": "7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0",
      "tokenizer": { "repository": "facebook/m2m100_418M", "revision": "55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636" },
      "memory_mb": 640,
      "token_memory_kb": 800,
      "batch_tokens": 1024
    }
  ],
  "routes": [
    { "source": "es", "target": "en", "model": "from_romance", "score": 2 },
    { "source": "es", "target": "en", "model": "m2m100-418m", "score": 1 },
    { "source": "en", "target": "es", "model": "to_romance", "score": 2 },
    { "source": "es", "target": "nl", "model": "m2m100-418m", "score": 1 },
    { "source": "nl", "target": "es", "model": "m2m100-418m", "score": 1 }
  ]
}
```

This file keeps the two OPUS-MT models for Spanish and English, and adds M2M100 418M for Dutch. Spanish into English is covered by two models; the route with the higher score, `from_romance`, serves it. The scores of this example are illustrative: use the scores you measured on your own texts.

A routes file replaces the built-in catalogue completely: list every pair you want, including those of OPUS-MT. The routes of the built-in choice are in `engine/translation_engine/library.py`.

### Fields of a model

| Field | Adapters | Required | Meaning |
|---|---|---|---|
| `name` | All | Yes | The name of the model in the catalogue. Routes name it, and the answers of the service show it in `routes` |
| `adapter` | All | Yes | How the engine runs it: `opus-mt`, `multilingual` or `fake` |
| `repository` | `opus-mt`, `multilingual` | Yes | The repository of the model on Hugging Face |
| `revision` | `opus-mt`, `multilingual` | Yes | The exact revision of the repository, so that every build uses the same weights |
| `tags` | `opus-mt`, `multilingual` | No | For `opus-mt`: each target language and the tag the model expects in front of the text (`es` → `spa`); leave it out for a model with only one target language. For `multilingual`: each language and the code the model uses, for languages the engine does not know |
| `scheme` | `multilingual` | Yes | `nllb` or `m2m100`: how the model is told the languages |
| `tokenizer` | `multilingual` | Yes | `repository` and `revision` of the original model, from which the tokenizer is taken |
| `memory_mb` | All | No | Memory of the model once loaded, in MiB, used to plan the slots. 768 when left out |
| `token_memory_kb` | All | No | Memory every token of a batch in flight adds while it is translated, in KiB, used to plan the tokens per batch. 512 when left out. A file that still gives `slot_memory_mb` is read as that memory spread over `batch_tokens` |
| `batch_tokens` | All | No | Most tokens per batch. 2048 when left out; the engine gives less when its memory does not hold every slot with that batch, and `ENGINE_BATCH_TOKENS` replaces it |

The adapters:

| Adapter | For | What happens when the image is built |
|---|---|---|
| `opus-mt` | Any OPUS-MT model of Hugging Face | The model is downloaded at its revision and converted to CTranslate2 with int8 weights, keeping the attention used for alignment |
| `multilingual` | NLLB-200 and M2M100 models already converted to CTranslate2 | The converted weights and the tokenizer of the original model are downloaded at their revisions |
| `fake` | Tests | Nothing: the model answers without weights |

### Fields of a route

| Field | Required | Meaning |
|---|---|---|
| `source` | Yes | The language it translates from, as the service writes it (`es`) |
| `target` | Yes | The language it translates into |
| `model` | Yes | The `name` of one of the models |
| `score` | No | A number; when several routes cover the same pair, the highest wins. A missing or `null` score counts as 0, and between equal scores the first route of the file wins |

The engine checks the file when it starts and when the image is built. It refuses an unknown adapter, a route that names a model that is not in the list, and, for a `multilingual` model, a language it has no code for; the message names the problem.

## Codes of languages

- For `opus-mt`, a multilingual OPUS-MT model is told the target language by a tag, such as `>>spa<<`. `tags` must hold every target language of its routes. The two built-in OPUS-MT models also know German (`deu`): with the tags above, a routes file can add routes between German and the Romance languages, such as `de` into `es` with `to_romance` and `es` into `de` with `from_romance`.
- For `nllb`, the engine knows the codes of 38 languages, listed in [Choose a model](page:guides/choose-a-model). For another language, add it to `tags`, for example `"tags": { "sw": "swh_Latn" }`.
- For `m2m100`, the code of the service is used as it is, unless `tags` gives another; it must be one of the 100 codes of M2M100.

## Build the engine with the file

The file is read when the image is built, to put the models inside, and when the engine starts, to know its routes. Both happen inside the image, so the file goes in the folder of the code of the engine.

1. Save the file as `engine/translation_engine/routes.json`.
2. Build the image, from the root of the repository:

   ```bash
   docker build --target runtime -t translation-service-engine:custom \
     --build-arg ROUTES_FILE=translation_engine/routes.json engine
   ```

3. Tell the engine to use it at start, in `engine.env` with Docker Compose or in the config map `translation-service-engine-config` with Kubernetes:

   ```bash
   ROUTES_FILE=translation_engine/routes.json
   ```

4. Use the new image: `TRANSLATION_ENGINE_IMAGE=translation-service-engine:custom` with Docker Compose, or the `images` section of your overlay with Kubernetes.

With a routes file, `ENGINE_MODEL` and `ENGINE_LANGUAGES` are ignored. `ENGINE_MODEL=fake` is the exception: it always runs the model without weights.

## Check

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/routes
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

`GET /v1/routes` lists one route per pair, the winning one, with its model and score. In `GET /v1/operations/engine`, `model` is `null` with a routes file, and `models` lists every model loaded.

The engine plans its slots and its tokens per batch with the sum of `memory_mb` of every model and the largest `token_memory_kb`. Give real figures for your models, measured as [Efficiency of the engine](page:studies/engine-efficiency) explains, or the engine may plan batches that do not fit in its memory; see [Blocks and capacity](page:concepts/blocks-and-capacity).

> [!WARNING]
> Check the licence of every model you add. NLLB-200 models are licensed CC BY-NC 4.0 and may not be used for commercial purposes.
