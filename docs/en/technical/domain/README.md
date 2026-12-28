---
id: DOM
status: draft
origin: code
sourceOfTruth: code
---

# Domain model

## Purpose

Translating one short text is straightforward; translating everything else is not. Timed segments lose their times when they are translated as plain text, documents lose their markup, a text with a passage in another language comes out wrong, a long job is lost when a machine fails, and each application ends up wiring its own model and its own queue. The service translates loose texts, timed segments and whole documents by the best route the machine has for each pair of languages, keeping the times of segments and the format of documents. This model names the concepts behind that work.

## Hierarchy of entities

The vertical position of an entity expresses its importance to the project objective. It is not UML inheritance or composition.

| Level | Meaning | Entities | Why they are here |
| --- | --- | --- | --- |
| 1 | Core: the project cannot exist without them | Request | The service exists to take a request for the translation of some content and carry it to its end. |
| 2 | Structural: depend directly on the core | Content, Target, Result | A request carries one content, asks for one or more target languages and ends with one result per language. |
| 3 | Detail: qualify or specialise level 2 | Unit, Block, Job | The content is cut into pieces in their language; the pieces of a language are grouped in blocks; each step of the work is a job. |
| 4 | Support: catalogues, audit, configuration | Route, Credential, Message | They decide who may ask, which model translates each pair and how other services hear about the work. |

## Diagrams

![Domain model](./domain-model.svg)

![Simplified domain model](./domain-model-simple.svg)

## Entity dictionary

| Entity | Level | Definition | Key attributes | Omitted attributes and why |
| --- | --- | --- | --- | --- |
| Request | 1 | One ask for the translation of one content into one or more languages, from the API or from an order. | `uuid`, `reference`, `priority`, `source_language`, `status`, `history`, `failure` | Counts and times are in the [data model](../design/data-model/data-model.svg). |
| Content | 2 | What is translated: loose `texts`, timed `segments` or a `document` in `plain`, `markdown` or `html`. Each piece may carry its own language. | `kind`, the pieces, the format | It is kept inside its request and erased when the request ends. |
| Target | 2 | One language asked for, which moves on its own. | `language`, `status`, `routes`, `copied`, `untranslated`, `review`, `failure` | Block counters are in the data model. `review` lists the pieces left without translation, `{index, reason}`. |
| Result | 2 | The whole content in one language once it is done. | `content`, `item_count`, `sha256`, `bytes`, `routes`, `expires_at` | |
| Unit | 3 | One piece of the content in its language: a text, a segment or a passage of a document. | position, `language`, text | Units are computed from the content, never stored as rows. |
| Block | 3 | A group of up to `BLOCK_UNITS` pieces of one source language, translated in one call to the engine. | `language`, `index`, `source`, `units`, `broken` | It keeps the positions of its pieces, not their text, and the positions whose translation came out broken; its items and translations are erased once its language ends. |
| Job | 3 | One unit of work in the queue: plan, block, assembly or retention. | `type`, `status`, `attempts`, `available_at` | |
| Route | 4 | The model that translates one pair of languages, with its score. | `source`, `target`, `model`, `score` | Routes are configuration of the engine, not a table. |
| Credential | 4 | A service key or a token that names a requester and carries scopes. | id, scopes, expiry | Only the hash of a service key is kept, in a file. |
| Message | 4 | An order received or an event published on the bus. | type, `uuid`, `fired_at` | Kept by the messaging library. |

## Business rules

| ID | Rule | Entities | Source |
| --- | --- | --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work; one used by another requester is refused. | Request | `RequestsService.store`, `repeated` |
| RN-002 | Content over `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` or `MAX_TARGETS` is refused. | Request, Content | `RequestsService.check` |
| RN-003 | Each piece is translated from its own language; a piece already in the target language is copied; a piece in a language without a route is left as it is and counted. | Unit, Target | `PlanRunner.planTarget`, `ContentUnitsBuilder` |
| RN-004 | A target language without a route from the main language fails alone with `pair_unsupported`. | Target, Route | `PlanRunner` |
| RN-005 | Segments keep their times; documents keep their markup. | Content, Result | `DocumentCodec`, `engine/translation_engine/sentences.py` |
| RN-006 | A full engine, an engine loading a model and an engine that does not answer or hangs make a job wait without spending an attempt; an engine that fails is tried again, each failure spending an attempt; an engine that refuses a call for good fails the language at once. | Job | `EngineOutcomes` |
| RN-007 | A request ends `completed` when every language is done, `partially_completed` when some are done and some failed, and `failed`, always with a failure, when none is done. | Request, Target | `RequestLedger.closeIfDone` |
| RN-008 | A requester sees only its own requests, unless it holds `translations:read_all`; any other request answers `404`. | Request, Credential | `RequestsService.visible` |
| RN-009 | A result exists from the moment its language is done until `RESULT_RETENTION_HOURS` after it. | Result | `AssemblyRunner`, `RetentionRunner` |
| RN-010 | A cancellation that arrives before its request leaves the request canceled, with `translation_canceled`, and the request creates no work when it arrives. | Request, Message | `RequestsService.cancelOrder` |
| RN-011 | Each `translation_completed` carries the whole content of one language, in ordered parts when it does not fit in `EVENT_MAX_BYTES`, each with the fingerprint of the whole. | Message, Result | `ContentParts` |
| RN-012 | An event is published if and only if its change was saved. | Message | `EventOutbox` |
| RN-013 | A job that runs out of attempts fails its language, or its request for a plan, and raises `notification_generated`. | Job, Target, Request | `ServiceWorker`, `RequestLedger` |
| RN-014 | An immediate translation is limited by `IMMEDIATE_MAX_TEXTS` and `IMMEDIATE_MAX_CHARACTERS` and stores nothing. | Route | `ImmediateTranslationService` |
| RN-015 | The content of a request is erased when the request ends. | Request, Content | `RequestLedger.closeIfDone`, `cancel` |
| RN-016 | The models come from configuration (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); for each pair the route with the best score wins, and every route is one model. | Route | `engine/translation_engine/catalogue.py` |
| RN-017 | With signature checks on, an unsigned, altered or foreign order is rejected. | Message | `MessageGuard` |
| RN-018 | Two languages that end at once close their request exactly once: the row of the request is locked before it is closed. | Request | `RequestLedger.closeIfDone` |
| RN-019 | A service key removed from `AUTH_KEYS_FILE` stops being accepted without restarting. | Credential | `ServiceKeyStore` |
| RN-020 | An answer of the engine is kept when it has one translation per item. The items the engine reports broken, after trying each again, are kept as it left them (empty, or the source when it is one short word) and their positions are written on the block, instead of failing the language. A short answer, a blank translation the engine did not report, or an engine that reports broken items without naming them is asked again, spending an attempt, up to `BLOCK_BROKEN_RETRIES` times; then the language fails with `translation_broken`. The engine fails a call with `translation_broken` only when every text of it is broken. | Block, Target | `BlockRunner.problemOf`, `BlockRunner.brokenOf`, `engine/translation_engine/engine.py` |
| RN-021 | Only a request still being worked on can be canceled; one that ended keeps its results. | Request, Result | `RequestLedger.cancel` |
| RN-022 | Every change to a request, its languages or its blocks locks the request first. | Request, Target, Block | `RequestLedger.lock` |
| RN-023 | When a language is assembled, the positions its blocks left broken become its `review`: `[{index, reason: "broken"}]`, `index` being the position of the piece in the content sent (the segment, for timed segments). It is shown in the target of the API, in its result and in every part of `translation_completed`; it is empty when nothing was left, and a client older than it reads its absence as nothing to review. | Target, Result, Message | `AssemblyRunner`, `request.views.ts` |
| RN-024 | A translation that repeats the same word as its source does ("bla bla bla") is not broken: repetition counts as broken only when the source does not repeat itself. | Block | `engine/translation_engine/text.py` (`looks_broken`, `repeats_itself`) |
| RN-025 | An immediate translation keeps the order of its texts: a text whose translation stays broken comes back as the model wrote it (the engine is asked with `keep_broken`) and is named in `errors` with the code `translation_broken`; the call never fails for broken texts. | Route | `ImmediateTranslationService.translate`, `engine/translation_engine/engine.py` (`_translate_checked`) |

## Lifecycles

State diagram of a request. `completed`, `partially_completed`, `failed` and `canceled` are final. Each transition names the use case that causes it.

![Lifecycle of a request](./entity-states/entity-states.svg)

State diagram of a target language. Each language moves on its own.

![Lifecycle of a target language](./entity-states/target-states.svg)

State diagram of a block. Blocks are not shown by the API; their rows stay as long as their request.

![Lifecycle of a block](./entity-states/block-states.svg)

State diagram of a job of the queue.

![Lifecycle of a job](./entity-states/job-states.svg)
