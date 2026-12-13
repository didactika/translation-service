---
id: UC-008
name: listRoutes
title: List the routes and languages
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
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
| Package | Catalogue |
| Goal | Know which pairs of languages the service translates and with which model. |
| Type | Primary, supporting |
| Level | User goal |
| Requirement | RF-010 |
| Domain entities | Route, Model |

## Context

The pairs depend on the models the operator configured. A requester reads the routes, each pair with its model and score, or the languages with the targets each one reaches.

## Preconditions

- The requester holds `translations:read`.

## Postconditions

- Success: The requester has the routes or the languages.
- Failure: The engine does not answer and the service says so.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/routes` or `GET /v1/languages`. | Asks the engine for its routes. |
| 2 | Receives the pairs with model and score, or each language with its targets. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The engine does not answer. | Answers `503 engine_unavailable`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-016 | For each pair the route with the best score wins; the models come from configuration. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
