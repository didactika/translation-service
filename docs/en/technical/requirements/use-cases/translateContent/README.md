---
id: UC-004
name: translateContent
title: Translate content
actor: Requester, OrderingService
package: Translation
status: draft
origin: code
sourceOfTruth: code
entryPoints: TRANSLATION_PLAN, TRANSLATION_BLOCK, TRANSLATION_ASSEMBLY, main.worker
requirement: RF-003, RF-004, RF-014
includes: 
extends: 
---

# UC-004 Translate content

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/translateContent/README.md) | [Design](../../../design/use-cases/translateContent/README.md) | [Implementation](../../../implementation/use-cases/translateContent/README.md) | [Tests](../../../implementation/use-cases/translateContent/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester, Ordering service |
| Secondary actors | Operator, who receives `notification_generated` when a job fails for good. |
| Package | Translation |
| Goal | Translate the content of a stored request into each target language, keeping times and format, and list the pieces that could not be translated instead of losing the language. |
| Type | Secondary, essential |
| Level | Subfunction |
| Trigger | The `worker` claims the `TRANSLATION_PLAN` job of a request in `queued`. |
| Requirement | RF-003, RF-004, RF-014 |
| Domain entities | Request, Content, Unit, Block, Target, Result, Route, Job |

## Context

Once a request is stored, the `worker` and the translation engine do the work. Each target language moves on its own: a language that cannot be translated fails alone and the others go on. A model sometimes produces a loop or debris for a piece; the engine tries that piece again, and a piece that stays broken is left empty and listed in the `review` of its language, so that a few such pieces never cost the whole language.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester, Ordering service | Every language as soon as it is done, with times and markup kept, each piece from its own language, and the pieces to check listed; a language that fails says why. |
| Person reading the translation | No loops or debris of a model in the text. |
| Operator | The engine never runs out of memory; a waiting engine costs no attempts; each request gets its share of the slots. |

## Preconditions

- A request in `queued` with its targets in `pending` and its `TRANSLATION_PLAN` job.
- The engine is ready, with the models of its catalogue loaded.

## Postconditions

- Success: Each language is `done`, with its result, its fingerprint and its `review` (empty when nothing was left), or `failed` with its failure; the request is `completed` when every language is done, `partially_completed` when some are done and some failed, `failed` when none is; its content is erased and `translation_request_completed` is published.
- Failure: A plan that cannot run fails the whole request, with every language, and publishes `translation_failed`.
- Minimal guarantee: a few broken pieces never fail a language; two languages that end at once close their request exactly once.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 |  | The `worker` claims the plan, moves the request to `planning` and asks the engine for its routes. |
| 2 |  | Turns the content into pieces, each in its own language (a document keeps its markup apart). |
| 3 |  | For each target, sets aside what is already in the target language (copied) and what is in a language without a route (left as it is), and cuts the rest into blocks of up to `BLOCK_UNITS` pieces of one source language. |
| 4 |  | In one transaction moves the request to `translating`, each target to `translating`, writes each block with the items it sends, and queues one `TRANSLATION_BLOCK` job per block. |
| 5 |  | Claims blocks on any worker, sharing the slots of the engine between the requests that have blocks; the first block of the request stamps `started_at` and publishes `translation_started`. |
| 6 |  | Sends the items of the block to the engine by the route of its pair; segments are joined into sentences and the translation is shared back among them, keeping their times. |
| 7 |  | The engine checks every translation; one that looks broken (a loop, debris, far too long) is translated again forbidding repetition; an answer comes back with one translation per item and no broken item. |
| 8 |  | Keeps the translations of the block and its route; the last block of the language moves it to `assembling` and queues `TRANSLATION_ASSEMBLY`, in the same transaction. |
| 9 |  | Puts the translations back into a content of the same kind (segments with their times, a document in its format), marking pieces left in another language, and computes the fingerprint and the `review` of the language. |
| 10 |  | In one transaction marks the language `done`, stores the result until `RESULT_RETENTION_HOURS`, erases the texts of its blocks and publishes `translation_completed` in as many parts as `EVENT_MAX_BYTES` needs. |
| 11 |  | When the last language ends, locks the request, closes it as `completed`, `partially_completed` or `failed`, erases its content and publishes `translation_request_completed`. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 3 | A target has no route from the main language. | Fails that target with `pair_unsupported` and publishes `translation_failed` for it; the others go on. | Step 4 |
| A2 | 3 | A target has nothing to translate: every piece is copied or left as it is. | Queues its assembly at once. | Step 9 |
| A3 | 7 | A few translations stay broken after the second try. | The engine leaves each one empty (or as it was, when it is one short word) and names its position; the block keeps the answer and the positions in `broken`; the language goes on. | Step 8 |
| A4 | 9 | Blocks of the language left broken pieces. | Their positions in the content become `review`, `[{index, reason: "broken"}]`, in order; the language is still `done`. | Step 10 |
| A5 | 1, 6 | The engine is full, or loading the model of the route. | Waits without spending an attempt; the request says `waiting_for: engine_capacity`. | Same step |
| A6 | 1, 6 | The engine does not answer, or hangs past `ENGINE_TIMEOUT_MS`. | Waits without spending an attempt, asking every 5 seconds during `ENGINE_UNAVAILABLE_GRACE_MS` from the first unanswered call of the job, then every 30; the request says `waiting_for: engine_unavailable`. | Same step |
| A7 | 6 | The engine failed, or refused a call it says may work later. | Tries again with a growing wait, spending an attempt. | Step 6 or E4 |
| A8 | 7 | The answer is short, has a translation that is not text, reports broken items without naming them, or has a blank the engine did not report. | Asks again, spending an attempt, up to `BLOCK_BROKEN_RETRIES` times. | Step 6 or E3 |
| A9 | 5 | The request was canceled or its language ended meanwhile. | The job changes nothing and is skipped with its reason; an answer that arrives late is dropped. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | The engine refuses the routes for good, or the plan runs out of attempts. | Fails the whole request and every language, and publishes `translation_failed`. | End |
| E2 | 7 | Every text of the call is broken. | The engine answers `422 translation_broken`; the language fails at once with it. | Step 11 |
| E3 | A8 | The answers stay unusable after `BLOCK_BROKEN_RETRIES`. | Fails the language with `translation_broken`. | Step 11 |
| E4 | 6 | The engine refuses the call for good, says `model_not_resident` `ENGINE_NOT_RESIDENT_LIMIT` times in a row, or the block runs out of attempts or waits. | Fails the language with the code of the engine, `model_not_resident`, the code the job kept or `engine_unavailable`, and raises `notification_generated` when a job failed. | Step 11 |
| E5 | 10 | The result does not fit in events of `EVENT_MAX_BYTES`. | Fails the language once with `content_too_large`. | Step 11 |
| E6 | 9 | A block holds fewer or more translations than pieces. | Fails the language with `translation_broken`. | Step 11 |

## Business rules

| ID | Rule |
| --- | --- |
| RN-003 | Each piece is translated from its own language; what is already in the target language is copied; a piece in a language without a route is left as it is and counted. |
| RN-004 | A target language without a route from the main language fails alone with `pair_unsupported`. |
| RN-005 | Segments keep their times; documents keep their format. |
| RN-006 | A full, loading, absent or hanging engine makes a job wait without spending an attempt; a failing engine is tried again, each failure spending an attempt; a refusal for good fails the language at once. |
| RN-007 | A request ends `completed`, `partially_completed` or `failed`, always with a failure when none is done. |
| RN-013 | A job that runs out of attempts fails its language, or its request for a plan, and raises `notification_generated`. |
| RN-015 | The content of a request is erased when the request ends. |
| RN-016 | For each pair the route with the best score wins. |
| RN-018 | Two languages that end at once close their request exactly once. |
| RN-020 | Broken items the engine names are kept and written on the block; an unusable answer is asked again, then fails the language. |
| RN-022 | Every change locks the request first. |
| RN-023 | The broken positions become the `review` of the language when it is assembled. |
| RN-024 | A repetition already in the source is not broken. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-001 | Blocks run in parallel on every slot; the control plane is never the bottleneck. |
| RNF-003 | A crash repeats at most the blocks that were running; a failing language does not hold back the others. |
| RNF-004 | The engine admits work by slots and answers `429` when full. |
| RNF-007 | The content is erased when the request ends; the texts of a block when its language ends. |
| RNF-010 | A few broken pieces are listed, never the cause of a failed language. |

## Extension points

| Point | Use case |
| --- | --- |
| Any step while the request is worked on | [Cancel a translation](../cancelTranslation/README.md) (UC-007). |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Segments translated into several languages, block by block, keeping their times | `tests/integration/translations.spec.ts:55` |
| S2 | Steps 2 and 3 | Each segment from its own language; copied pieces; a language without route left out | `tests/integration/translations.spec.ts:104` |
| S3 | Step 9 | A Markdown document keeps its format | `tests/integration/translations.spec.ts:150`, `tests/unit/content.spec.ts:32` |
| S4 | Step 6 | Segments translated as sentences and shared back | `engine/tests/test_server.py:65` |
| S5 | Step 7 | A broken result translated again without repetition | `engine/tests/test_server.py:73` |
| S6 | A1 | A target without route fails; the others complete | `tests/integration/translations.spec.ts:122` |
| S7 | A3 and A4 | Broken items the engine names kept empty and listed for review; nothing listed when every item is translated | `tests/integration/engine-answers.spec.ts:93`, `tests/integration/engine-answers.spec.ts:110` |
| S8 | A3 | A text that stays broken left empty and its position returned; broken sentences name every segment they cover | `engine/tests/test_server.py:100`, `engine/tests/test_server.py:109` |
| S9 | RN-024 | A repetition the source already has is not broken; loops and debris are | `engine/tests/test_text.py:66`, `engine/tests/test_text.py:12` |
| S10 | A5 and A7 | Waits while the engine is full; tries again when it fails | `tests/integration/translations.spec.ts:198` |
| S11 | A5, E4 | Waits for a model being loaded; fails with `model_not_resident` when said too often | `tests/integration/engine-answers.spec.ts:129` |
| S12 | A6 | Waits for an engine that hangs; never spends an attempt on an engine that does not answer | `tests/integration/engine-answers.spec.ts:144`, `tests/integration/engine-answers.spec.ts:179` |
| S13 | A8 and E3 | No short answer nor unnamed broken items kept; asked again, then the target fails | `tests/integration/engine-answers.spec.ts:78` |
| S14 | A9 | The answer of a block whose request was canceled is dropped | `tests/integration/api-edges.spec.ts:302` |
| S15 | E2 | A call whose every text is broken fails; a target none of whose texts can be translated fails without holding back the others | `engine/tests/test_server.py:123`, `tests/integration/translations.spec.ts:217` |
| S16 | E4 | A refusal for good fails the target at once, whatever the code | `tests/integration/engine-answers.spec.ts:119` |
| S17 | E4 | A block out of attempts fails its language and raises the alert; a wait past the worker's limit fails it with `engine_unavailable` | `tests/integration/worker.spec.ts:67`, `tests/integration/worker.spec.ts:85` |
| S18 | E1 | A plan out of attempts fails the whole request | `tests/integration/worker.spec.ts:98` |
| S19 | E5 | A result that does not fit in events fails its target at once | `tests/integration/request-lifecycle.spec.ts:105` |
| S20 | Step 11 | No language translated: the request fails | `tests/integration/translations.spec.ts:138` |
| S21 | Step 5 | The slots shared between requests | `tests/integration/fair-share.spec.ts:89` |
| S22 | RN-022 | The request locked before its target | `tests/integration/request-lifecycle.spec.ts:81` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### The plan

![The plan](./specification.svg)

### The blocks

![The blocks](./specification-blocks.svg)

### The assembly

![The assembly](./specification-assembly.svg)
