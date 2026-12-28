---
id: UC-001
name: translateNow
title: Translate short texts at once
actor: Requester
package: Immediate
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/translate
requirement: RF-001
includes: 
extends: 
---

# UC-001 Translate short texts at once

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/translateNow/README.md) | [Design](../../../design/use-cases/translateNow/README.md) | [Implementation](../../../implementation/use-cases/translateNow/README.md) | [Tests](../../../implementation/use-cases/translateNow/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Secondary actors | None: the engine is part of the system. |
| Package | Immediate |
| Goal | Get a few texts translated in the same call, without storing anything. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `POST /v1/translate` |
| Requirement | RF-001 |
| Domain entities | Route |

## Context

An application needs a label, a sentence or a short list in another language while a person waits. It does not want a request to follow: it sends the texts and gets them back translated, in the same order. The call is urgent for the engine: it waits a short while for the next free slot instead of being refused at once.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | One translation per text, in order, at once; a clear refusal when the engine cannot take it. |
| Person waiting for the screen | An answer in seconds, never a queue. |
| Operator | Nothing is stored and nothing is logged with content. |

## Preconditions

- The requester holds `translations:write` and is within the rate limits.
- The texts are within `IMMEDIATE_MAX_TEXTS` and `IMMEDIATE_MAX_CHARACTERS`.

## Postconditions

- Success: The requester has one text per text sent, in order, and the route used (model and score). Nothing is stored.
- Failure: The answer says why; nothing is stored either.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `POST /v1/translate` with `source_language`, `target_language` and `texts`. | Identifies the credential, checks `translations:write`, and validates the body and that there is no query. |
| 2 |  | Checks the number of texts and of characters. |
| 3 |  | Sends the texts to the engine in one urgent call: it waits up to `ENGINE_URGENT_WAIT_MS` for a slot of its process, and the engine up to `ENGINE_URGENT_WAIT_SECONDS` for its next free slot, ahead of the blocks of the requests. |
| 4 |  | The engine translates each text; a translation that looks broken is translated once more forbidding repetition. |
| 5 | Receives `200` with `texts` translated, in order, `route`, and `errors` naming any text that came out broken (empty when none). |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 3 | The source and the target language are the same. | Gives the texts back as they are, with the route `copy`; the engine is not called. | Step 5 |
| A2 | 4 | A text still looks broken after the second try. | That text comes back as the model wrote it, and `errors` names it: `{index, code: "translation_broken"}`. Nothing is held back; whoever wants another try asks again. | Step 5 |
| A3 | 4 | Every text that is not blank comes out broken. | Answers `200` all the same, every text as the model wrote it and named in `errors`. | Step 5 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `translations:write`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | The body does not follow the schema, or the call has a query parameter. | Answers `400 invalid_request`. | End |
| E3 | 2 | The texts are over the limits. | Answers `422 content_too_large`. | End |
| E4 | 3 | No slot frees within `ENGINE_URGENT_WAIT_MS` or `ENGINE_URGENT_WAIT_SECONDS`. | Answers `503 engine_busy`. | End |
| E5 | 3 | The engine does not answer. | Answers `503 engine_unavailable`. | End |
| E6 | 3 | The pair has no route. | Answers `422 pair_unsupported`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-014 | An immediate translation is limited by `IMMEDIATE_MAX_TEXTS` and `IMMEDIATE_MAX_CHARACTERS` and stores nothing. |
| RN-016 | The route of the pair is the one with the best score. |
| RN-024 | A repetition already in the source is not broken. |
| RN-025 | A text that stays broken comes back as the model wrote it and is named in `errors` with its code; the immediate translation never fails for broken texts. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `translations:write`. |
| RNF-007 | Nothing of the content is stored or logged. |
| RNF-009 | The body and the answers follow `docs/api/openapi.yaml`. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow, A1, E3, E4, E6 | Texts translated with the route; same language copied; over the limits, busy and no route refused; nothing stored | `tests/integration/translations.spec.ts:165` |
| S2 | E1 | `401` without a credential and `403` without the scope | `tests/integration/api-edges.spec.ts:194` |
| S3 | E2 | Bodies off the schema and query parameters refused with `400` | `tests/integration/api-edges.spec.ts:60`, `tests/integration/api-edges.spec.ts:128` |
| S4 | Step 3 | The calls of the API are urgent and never divided among the worker replicas | `tests/integration/engine-answers.spec.ts:239` |
| S5 | Step 3 | An urgent call waits for the next free slot before anyone else; it gives up when none frees in time | `engine/tests/test_admission.py:19`, `engine/tests/test_admission.py:50` |
| S6 | A2 | A text that stays broken comes back as the model wrote it, named in `errors` | `tests/integration/translations.spec.ts:186`, `engine/tests/test_server.py:129` |
| S7 | A3 | Every text broken: `200`, each named in `errors` | `tests/integration/translations.spec.ts:186`, `engine/tests/test_server.py:138` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
