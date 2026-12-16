---
id: UC-002
name: requestTranslation
title: Ask for a translation
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-002
includes: translateContent
extends: 
---

# UC-002 Ask for a translation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/requestTranslation/README.md) | [Design](../../../design/use-cases/requestTranslation/README.md) | [Implementation](../../../implementation/use-cases/requestTranslation/README.md) | [Tests](../../../implementation/use-cases/requestTranslation/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Have loose texts, timed segments or a whole document translated into one or more languages. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-002 |
| Domain entities | Request, Content, Target, Job |

## Context

An application has timed segments, a document or many texts to translate into several languages. It asks once, with the main language of the content and the target languages, and follows the request or the events.

## Preconditions

- The requester holds `translations:write`.
- The content is within `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` and `MAX_TARGETS`.

## Postconditions

- Success: One request exists in `queued`, with one target per language in `pending` and its plan job queued; or the request already stored under the same `request.uuid` is returned.
- Failure: Nothing is stored; the answer says why.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `POST /v1/translations` with `source_language`, `target_languages` and `content` (`texts`, `segments` or `document` in `plain`, `markdown` or `html`). | Checks the body and removes repeated target languages. |
| 2 |  | Checks the limits of the content. |
| 3 |  | Stores the request, one target per language and the job `TRANSLATION_PLAN`, in one transaction. |
| 4 | Receives `201` with the request. | Continues with [Translate content](../translateContent/README.md). |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The body does not follow the schema, or the content is over its limits. | Answers `400` or `422 content_too_large`. | End |
| A2 | 3 | The same requester already sent this `request.uuid`. | Answers `200` with the stored request. | End |
| A3 | 3 | Another requester used this `request.uuid`. | Answers `409 request_uuid_taken`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work. |
| RN-002 | Content over `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` or `MAX_TARGETS` is refused. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
