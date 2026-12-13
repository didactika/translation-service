---
title: Overview
summary: What the translation service is, what it takes in and gives back, the pieces it is made of and the words this documentation uses.
order: 10
---

The translation service translates written content from one language into one or more others. It takes loose texts, timed segments of a subtitle file or a whole document, and gives back the same content in each target language: the same number of texts, the same segments with the same times, or the same document with the same markup.

It is built to keep the shape of what it receives, to translate a content that mixes several languages, to use the whole machine without running out of memory, and to lose as little work as possible when a process stops.

## What it takes in and what it gives back

| You give | You get |
|---|---|
| The content: loose texts, timed segments, or a document in plain text, Markdown or HTML | The same content in each target language, of the same kind |
| Its main language and the languages to translate into (up to 20 by default) | A request with a status you can follow, and the state of each target language |
| Optionally: your own identifier for the request, a free text of yours and a priority | The result of each language as JSON, and also as WebVTT, SubRip or text for segments, or as the document itself |
| Optionally: the language of any piece that is not in the main language | Events on a message bus that tell each step; the event of each language carries its whole translated content |

The service keeps the content only while it works on it, and deletes each result after a set time (seven days by default).

There are three ways to ask:

- `POST /v1/translations` on the HTTP API, for any content;
- an *order*, a message named `translate_content` published on a RabbitMQ message bus, with the same body;
- `POST /v1/translate`, for a few short texts translated while the call waits, like an online translator. Nothing is stored.

## What happens to a request

1. The service checks the request against its limits, stores it and queues its plan.
2. The plan takes the content apart into pieces of text, each in its own language. For each target language it decides which pieces to translate, which to copy because they are already in that language, and which to leave as they are because no model translates their language. It cuts the pieces to translate into *blocks* of one source language.
3. The blocks are translated in parallel by the translation engine, each with the best model the engine has for its pair of languages.
4. When every block of a language is done, the service puts the translated pieces back into a content of the same kind, stores it and publishes it.
5. When every language has ended, the request ends.

[How it works](page:concepts/how-it-works) follows a request step by step.

## The pieces

The service is a *control plane* (the part that takes requests, keeps their state and hands out work) written in TypeScript with NestJS, plus a *translation engine* (the part that runs the translation models) written in Python. The control plane is one container image that runs as four processes.

| Piece | What it does |
|---|---|
| `api` | Answers the HTTP API and translates short texts at once. It keeps no state of its own, so several copies can run side by side |
| `worker` | Takes work from the queue: plans, blocks, assemblies of each language and the deletion of old data. Several can run together |
| `subscriber` | Reads the orders from the message bus. Not needed when everything is asked through the API |
| `publisher` | Sends the events to the message bus. Not needed when events are switched off |
| Translation engine | Runs the translation models on the processor, in batches, within a memory budget. It has no public port and answers only the control plane |
| PostgreSQL | Holds the requests, the results, the queue of work and the messages waiting to be sent |
| RabbitMQ | The message bus for orders and events. Optional |
| Migration image | A second image of the control plane that applies the database changes before a new version starts |

## Glossary

| Term | Meaning |
|---|---|
| Request | One translation asked for, into one or more target languages. It is identified by `request.uuid` |
| Reference | A free text of yours, up to 200 characters, that the service stores and gives back unchanged in every answer and event |
| Content | What is translated: `texts`, `segments` or a `document` |
| Piece | One text to translate: a loose text, the text of one segment, or one stretch of text of a document. The API calls the number of pieces `units` |
| Main language | The `source_language` of a request: the language of every piece that does not say its own |
| Target language | A language to translate into. Each one is followed on its own and can end differently |
| Copied | A piece already in the target language, given back as it was |
| Untranslated | A piece in a language that no route translates into the target language, given back as it was |
| Model | A neural network that translates. See [Routes and models](page:concepts/routes-and-models) |
| Weights | The files of a model, put inside the engine image when it is built |
| Many-to-many model | A model that translates between any two of its languages, such as NLLB-200 or M2M100 |
| Route | The model the engine uses for one pair of languages, such as Spanish to English |
| Catalogue | The list of models and routes the engine runs |
| Score | A number given to a route; when two routes cover the same pair, the higher score wins |
| CTranslate2 | A library that runs translation models fast on processors |
| int8 | Weights stored as 8-bit whole numbers instead of 32-bit decimal numbers; this *quantisation* takes less memory and runs faster |
| Segment | One timed piece of a subtitle file: a start, an end, in milliseconds, and a text |
| Alignment | Matching each translated word with the words of the original it comes from, used to share a translated sentence among its segments |
| Attention | What a model looks at in the original while it writes each word; OPUS-MT models give it back, and the engine uses it for alignment |
| Broken translation | A translation that looks like the loops or debris a model writes when it fails; the engine translates it again |
| Block | A group of pieces of one source language, translated in one call to the engine |
| Plan | The first job of a request: it finds the routes and cuts the blocks |
| Assembly | The last job of each target language: it puts the translated pieces back into a content |
| Slot | The right to translate one block in the engine at a given moment; the engine has a fixed number of slots |
| Thread | One processor core working for a slot; each slot has its own team of threads |
| Batch | Several pieces given to a model in one go, which is faster than one by one. Its size is counted in *tokens*, the pieces of words a model reads |
| Job | One unit of work stored in the queue, such as "translate block 3 of this language" |
| Queue | The table of PostgreSQL where jobs wait; it survives restarts |
| Lease | The reservation a worker holds on a job while it runs it; it expires if the worker dies |
| Order | A message that asks the service to do something: `translate_content` or `cancel_translation` |
| Event | A message the service publishes to tell that something happened, such as `translation_completed` |
| Message bus | The RabbitMQ broker through which orders and events travel |
| Routing key | The label of a message on the bus, used to deliver it to the queues that asked for it |
| Outbox | A table where events are written in the same database transaction as the change they tell about, and from which the publisher sends them |
| Inbox | A table that remembers the orders already received, so that a repeated delivery does nothing twice |
| Idempotency | Asking twice gives the same result as asking once; here, a repeated `request.uuid` creates no new work |
| Service key | A random credential created by the operator and sent in the `Authorization` header |
| JWT | A signed token issued by an identity provider, accepted as a credential when an issuer is configured |
| Scope | A permission attached to a credential, such as `translations:write` |
| Fingerprint | The SHA-256 hash of a translated content, used to check that it arrived complete |
| Retention | How long a kind of record is kept before the service deletes it |
| chrF++, BLEU, COMET | Three measures of translation quality used in the [studies](page:studies/overview): the first two compare characters and words with a human translation, the third uses a model trained on human judgements |

## Where to go next

- [Installation](page:getting-started/installation) to run the service with Docker Compose or Kubernetes.
- [First request](page:getting-started/first-request) to translate from nothing.
- [Choose a model](page:guides/choose-a-model) to decide which model fits your languages and your machine.
- [API reference](page:reference/api) and [events reference](page:reference/events) for every endpoint and message.
