---
id: UC-005
name: followTranslation
title: Follow translations
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-005
includes: 
extends: 
---

# UC-005 Follow translations

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/followTranslation/README.md) | [Design](../../../design/use-cases/followTranslation/README.md) | [Implementation](../../../implementation/use-cases/followTranslation/README.md) | [Tests](../../../implementation/use-cases/followTranslation/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Know where a request and each of its languages are, and find one's own requests. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-005 |
| Domain entities | Request, Target |

## Context

A requester that does not listen to the bus reads the status of a request and of each language, or lists its requests to find one by its `reference`.

## Preconditions

- The requester holds `translations:read`.

## Postconditions

- Success: The requester sees the request with its languages, or the page asked for.
- Failure: A request of another requester answers `404`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/translations/{uuid}`. | Finds the request among those the requester may see. |
| 2 |  | Answers with the status, the history and each target language with its status, counts and failure. |
| 3 | Sends `GET /v1/translations` with `status`, `reference`, `page` or `cursor`. | Answers with the newest requests first, one page in HAL with its links, and the next cursor when read by cursor. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request does not exist or belongs to another requester. | Answers `404`. | End |
| A2 | 3 | The cursor was not written by the service. | Answers `400`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-008 | A requester sees only its own requests, unless it holds `translations:read_all`. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
