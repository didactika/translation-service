---
id: UC-008
name: listRoutes
title: List the routes and languages
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/routes, GET /v1/languages
requirement: RF-010
includes: 
extends: 
---

# UC-008 List the routes and languages

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/listRoutes/README.md) | [Design](../../../design/use-cases/listRoutes/README.md) | [Implementation](../../../implementation/use-cases/listRoutes/README.md) | [Tests](../../../implementation/use-cases/listRoutes/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Secondary actors | None: the engine is part of the system. |
| Package | Catalogue |
| Goal | Know which pairs the service translates, with which model, before asking. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | `GET /v1/routes` or `GET /v1/languages` |
| Requirement | RF-010 |
| Domain entities | Route |

## Context

The routes depend on the models the operator configured. A requester reads them to know whether a pair can be translated and by which model, or reads each language with the languages it can be translated into. Both are read from the engine on every call.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | To know before asking whether a pair is translated, and how well. |
| Operator | The lists follow the models configured, with nothing to keep in step by hand. |

## Preconditions

- The requester holds `translations:read` and is within the rate limits.

## Postconditions

- Success: The requester has the routes, each pair with its model and score, or each language with its targets.
- Failure: The engine does not answer and the service says so.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/routes`. | Identifies the credential and checks `translations:read` and that there is no query. |
| 2 |  | Asks the engine for its routes: for each pair, the route with the best score. |
| 3 | Receives `200` with `items`, each with `source`, `target`, `model` and `score`. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | Sends `GET /v1/languages`. | Answers each language, in alphabetical order, with the languages it translates into. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `translations:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 2 | The engine does not answer, or answers an error. | Answers `503 engine_unavailable`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-016 | The models come from configuration (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); for each pair the route with the best score wins, and every route is one model. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The routes need `translations:read`; the engine is reached only by the control plane, with its token. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow, A1 | The routes, the languages and the capacity of the engine | `tests/integration/translations.spec.ts:330` |
| S2 | Step 2 | A routes file mixes models and the best score wins | `engine/tests/test_catalogue.py:42` |
| S3 | E2 | `503 engine_unavailable` | not covered |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
