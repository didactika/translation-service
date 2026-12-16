---
title: Choose a model
summary: How to decide which built-in model fits your languages, your machine and your licence with the figures of the study, how to build the engine image with it, which languages each many-to-many model knows and how to check what runs.
order: 80
---

The engine ships with five built-in choices of model, chosen with `ENGINE_MODEL` when its image is built. This guide helps you choose and then builds the image. [Routes and models](page:concepts/routes-and-models) explains what each model is.

## Decide

### The figures

The [study](page:studies/overview) measured every built-in model on a workstation with an Intel Core i9-14900KF processor and no graphics card, the translation running in a container of 8 cores. Quality was measured on the same 30 sentences per direction of the FLoRes-200 test set, which come with human translations, in the 20 directions between English, Spanish, French, Italian and Portuguese. Speed was measured over every sentence each engine translated: 200 per direction for OPUS-MT, NLLB-200 600M and M2M100 418M, 30 for the two larger models.

| `ENGINE_MODEL` | COMET | chrF++ | Words per second | Minutes for 7,200 words into 4 languages | Peak memory | Licence |
|---|---|---|---|---|---|---|
| `opus-mt` | 87.4 | 57.9 | 171 | 2.8 | 2.6 GB | Apache-2.0 |
| `nllb-200-1.3b` | 87.2 | 57.6 | 14 | 33.1 | 2.8 GB | CC BY-NC 4.0: not for commercial use |
| `m2m100-1.2b` | 86.5 | 55.9 | 14 | 34.5 | 2.5 GB | MIT |
| `nllb-200-600m` | 86.4 | 55.9 | 69 | 7.0 | 3.3 GB | CC BY-NC 4.0: not for commercial use |
| `m2m100-418m` | 84.7 | 54.1 | 68 | 7.0 | 2.7 GB | MIT |

- *COMET* is a score from 0 to 100 given by a model trained on human judgements of translations; *chrF++* compares the characters and words of a translation with the human one, also from 0 to 100. Higher is better for both.
- *Minutes for 7,200 words into 4 languages* is the time to translate about 28,800 words at the measured speed: a reference content of 7,200 words, translated into four languages.
- *Peak memory* is the highest memory of the translating process during the measurement.

[Translation engines](page:studies/translation-engines) has every figure, by direction, and the engines that are not in the engine.

### The choice

| Your situation | Choose | Why |
|---|---|---|
| Your languages are among English, Spanish, French, Italian and Portuguese | `opus-mt`, the default | The best quality of the built-in models in those languages, the fastest by far, and the only one that keeps the words of each timed segment in their own segment by attention |
| You need other languages, without commercial use | `nllb-200-600m` | It knows 200 languages, was one of the two fastest many-to-many models measured (69 words per second, against 68 for M2M100 418M) and has 86.4 of COMET |
| You need other languages, with commercial use | `m2m100-418m` or `m2m100-1.2b` | MIT licence. The larger one translates better (86.5 against 84.7 of COMET) and about five times more slowly |
| You need the best quality of a many-to-many model and speed matters less | `nllb-200-1.3b` | 87.2 of COMET, 14 words per second; not for commercial use |
| You need the five languages with OPUS-MT and some others | A routes file that mixes both | See [Add your own models and routes](page:guides/add-your-own-models-and-routes) |

> [!IMPORTANT]
> The study measured the models only between English, Spanish, French, Italian and Portuguese. Nothing is known from it about the quality of any model in other languages. Try your own texts before you rely on a model for a language outside those five.

> [!WARNING]
> NLLB-200 is licensed CC BY-NC 4.0. Do not use `nllb-200-600m` or `nllb-200-1.3b` for commercial purposes.

## Languages of the many-to-many models

With a many-to-many model, `ENGINE_LANGUAGES` lists the languages to translate between, separated by commas, at least two. The engine builds a route for every ordered pair: five languages give 20 routes. The default is `en,es,fr,it,pt`.

**NLLB-200** knows 200 languages, but writes each one with its own code, such as `spa_Latn`. The engine knows the code of these 38:

```text
ar bg ca cs da de el en es et eu fi fr gl he hi hr hu id it ja ko lt lv nl no pl pt ro ru sk sl sv th tr uk vi zh
```

For any other language of NLLB-200, give its code in the `tags` of the model in a routes file; see [Add your own models and routes](page:guides/add-your-own-models-and-routes).

**M2M100** knows these 100 language codes:

```text
af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv
ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn
tr uk ur uz vi wo xh yi yo zh zu
```

A language the model does not know stops the build of the image, and the start of the engine, with a message that names it.

## Build the engine image

The weights of the chosen model are put inside the image when it is built, and the image starts with that choice. Building needs access to Hugging Face to download the weights.

### With Docker

From the root of the repository:

```bash
docker build --target runtime -t translation-service-engine:nllb \
  --build-arg ENGINE_MODEL=nllb-200-600m --build-arg ENGINE_LANGUAGES=en,es,de,nl,pl engine
```

| Part | Meaning |
|---|---|
| `--target runtime` | Builds the image that runs, with the models inside |
| `-t translation-service-engine:nllb` | The name and tag of the new image |
| `--build-arg ENGINE_MODEL=…` | The model: `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m` or `m2m100-1.2b`. Empty means `opus-mt` |
| `--build-arg ENGINE_LANGUAGES=…` | The languages of a many-to-many model. Ignored by `opus-mt`, which has its own fixed pairs |
| `engine` | The folder of the engine, the context of the build |

Then use that image for the engine: with Docker Compose, set `TRANSLATION_ENGINE_IMAGE=translation-service-engine:nllb`; with Kubernetes, set the image `translation-service-engine` in the `images` section of your overlay.

### With Docker Compose

The Compose file passes the same two values to the build as `TRANSLATION_ENGINE_MODEL` and `TRANSLATION_ENGINE_LANGUAGES`. From `etc/compose`:

```bash
export TRANSLATION_ENGINE_MODEL=m2m100-418m
export TRANSLATION_ENGINE_LANGUAGES=en,es,fr,it,pt,de
export TRANSLATION_ENGINE_IMAGE=translation-service-engine:m2m100
docker compose build engine
POSTGRES_PASSWORD=change-me docker compose up -d engine
```

Setting `TRANSLATION_ENGINE_IMAGE` gives the new image its own name, so that it does not replace the tag of the published image. Keep the same three variables, for example in a `.env` file next to `docker-compose.yaml`, so that later commands use the same image.

> [!NOTE]
> The model is decided when the image is built. Setting `ENGINE_MODEL` in the environment of an engine built with another model makes it look for weights that are not in its image; with the read-only file system of the Compose file and of the Kubernetes base it cannot fetch them. To change the model, build the image again.

## Check what runs

Once the engine has loaded its models:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

```json
{
  "device": "cpu",
  "cores": 8,
  "slots": 2,
  "slots_free": 2,
  "threads_per_slot": 4,
  "batch_size": 1024,
  "memory_budget_bytes": 6871947673,
  "model": "m2m100-418m",
  "languages": ["de", "en", "es", "fr", "it", "pt"],
  "models": ["m2m100-418m"]
}
```

`model` is the choice; `languages`, every language some route reads or writes; `models`, the models loaded. `GET /v1/routes` lists every pair with its model, and `GET /v1/languages` each language with the languages it translates into. Translate a few texts of your own with `POST /v1/translate` before sending real work.

The log of the engine says how many models and routes it loaded:

```text
[engine] 1 models loaded, 30 routes
```

## Memory of each model

The engine plans its slots and its tokens per batch with the memory figures of its library: what the process takes once the model is loaded, and what every token of a batch in flight adds. Both were measured inside the engine with the real weights, in a container of 8 cores and 3.5 GiB, translating invented timed segments with 2 slots of 4 threads and batches of 512 and 1024 tokens; see [Efficiency of the engine](page:studies/engine-efficiency). The planned figures keep a margin over the measured ones:

| `ENGINE_MODEL` | Planned once loaded | Planned per token of a batch in flight | Measured in the engine, loaded (anonymous memory) | Measured per token in flight |
|---|---|---|---|---|
| `opus-mt` (two models) | 768 MiB | 400 KiB | 0.62 to 0.67 GiB | 0.26 to 0.39 MiB |
| `nllb-200-600m` | 896 MiB | 1024 KiB | 0.83 GiB | 0.97 to 0.99 MiB |
| `nllb-200-1.3b` | 1664 MiB | 1536 KiB | 1.55 GiB | 1.48 MiB |
| `m2m100-418m` | 640 MiB | 800 KiB | 0.59 GiB | 0.69 to 0.77 MiB |
| `m2m100-1.2b` | 1408 MiB | 1536 KiB | 1.28 GiB | 1.43 MiB |

Each model loaded in 2 to 7 seconds from its folder. [Deployment and sizing](page:guides/deployment-and-sizing) turns these figures into a size of container.
