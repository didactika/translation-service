---
id: UC-006
name: readResult
title: Read a translated result
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-006
includes: 
extends: 
---

# UC-006 Read a translated result

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/readResult/README.md) | [Design](../../../design/use-cases/readResult/README.md) | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Get the content of one language in the format needed. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-006 |
| Domain entities | Result, Target |

## Context

Each language has its own result as soon as it is done, even if others are still working. Segments can be read as JSON, WebVTT, SubRip or text; a document in its own format; texts as JSON.

## Preconditions

- The requester holds `translations:read` and may see the request.
- The language was asked for and is `done`.

## Postconditions

- Success: The requester has the content of the language.
- Failure: The answer says whether the language was not asked for, is not ready or is no longer kept.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/translations/{uuid}/targets/{language}/result` with `format`. | Checks the request and the language. |
| 2 |  | Reads the result and writes it in the format asked for. |
| 3 | Receives the content with its content type. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The language was not asked for. | Answers `404`. | End |
| A2 | 1 | The language is not done. | Answers `409 result_not_ready`. | End |
| A3 | 1 | The result passed `RESULT_RETENTION_HOURS`. | Answers `410 result_expired`. | End |
| A4 | 2 | The format does not fit the content, for example WebVTT for a document. | Answers `422 format_unsupported`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-009 | A result exists from the moment its language is done until `RESULT_RETENTION_HOURS` after it. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
