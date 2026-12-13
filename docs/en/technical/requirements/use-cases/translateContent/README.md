---
id: UC-004
name: translateContent
title: Translate content
actor: Requester, Ordering service
package: Translation
status: draft
origin: code
sourceOfTruth: code
requirement: RF-003, RF-004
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
| Package | Translation |
| Goal | Translate the content of a stored request into each target language, keeping times and format. |
| Type | Secondary, essential |
| Level | Subfunction |
| Requirement | RF-003, RF-004 |
| Domain entities | Request, Content, Unit, Block, Target, Result, Route, Job |

## Context

Once a request is stored, the `worker` and the translation engine do the work. Each target language moves on its own: a language that cannot be translated fails alone and the others go on.

## Preconditions

- A request in `queued` with its targets in `pending` and its `TRANSLATION_PLAN` job.
- The engine is ready, with the models of its catalogue loaded.

## Postconditions

- Success: Each language is `done` or `failed`; the request is `completed` when at least one is done, `failed` otherwise; its content is erased and `translation_request_completed` is published.
- Failure: A plan that runs out of attempts fails the whole request.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 |  | Takes the plan, asks the engine for its routes and turns the content into pieces, each in its language. |
| 2 |  | For each target, sets aside what is already in the target language (copied) and what has no route (left as it is), and cuts the rest into blocks of one source language; queues one job per block. |
| 3 |  | Translates each block on any worker; segments are joined into sentences and the translation is shared back among them, keeping their times. |
| 4 |  | The first block publishes `translation_started`; the last one of a language queues its assembly. |
| 5 |  | Rebuilds the content of the language (a document keeps its markup), stores the result with its fingerprint and publishes `translation_completed`. |
| 6 |  | When the last language ends, locks the request, closes it and publishes `translation_request_completed`. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 2 | A target has no route from the main language. | Fails that target with `pair_unsupported`; the others go on. | Step 3 |
| A2 | 3 | The engine is full, or fails. | Waits without spending an attempt, or retries spending one. | Step 3 |
| A3 | 3 | The text of a block cannot be translated, or its attempts run out. | Fails that language with `translation_broken` or `engine_unavailable`. | Step 6 |

## Business rules

| ID | Rule |
| --- | --- |
| RN-003 | Each piece is translated from its own language; what is already in the target language is copied; a piece in a language without a route is left as it is and counted. |
| RN-004 | A target language without a route from the main language fails alone with `pair_unsupported`. |
| RN-005 | Segments keep their times; documents keep their format. |
| RN-006 | A full engine makes a block wait without spending an attempt; a failing engine is tried again, each failure spending an attempt. |
| RN-007 | A request ends `completed` when at least one language is done, and `failed` when every language failed. |
| RN-015 | The content of a request is erased when the request ends. |
| RN-016 | The models come from configuration (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); for each pair the route with the best score wins. |
| RN-018 | Two languages that end at once close their request exactly once. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
