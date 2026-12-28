---
id: UC-006
name: readResult
title: Read a translated result
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/translations/:uuid/targets/:language/result
requirement: RF-006, RF-014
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
| Secondary actors | None. |
| Package | Requests |
| Goal | Get the content of one language as soon as it is done, in the format needed, and know which pieces to check. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `GET /v1/translations/{uuid}/targets/{language}/result` |
| Requirement | RF-006, RF-014 |
| Domain entities | Result, Target, Content |

## Context

Each language can be read as soon as it is done, while the others are still being translated. The JSON gives the translated content with its fingerprint and the pieces left for review; segments can also be read as WebVTT, SubRip or text, a document in its own format and loose texts as text, one per line.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | Each language at once, in its format, with the same fingerprint as the events, and the pieces to check before publishing. |
| Person reading the subtitles or the document | The times and the markup of the original. |
| Other requesters | Their results stay invisible. |

## Preconditions

- The requester holds `translations:read` and may see the request.
- The language was asked for and is `done`, and its result is within `RESULT_RETENTION_HOURS`.

## Postconditions

- Success: The requester has the content in the format asked for. Nothing changes.
- Failure: The answer says that the language was not asked for, is not ready, failed, was canceled, or that its result is no longer kept.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/translations/{uuid}/targets/{language}/result` with `format`. | Identifies the credential, checks `translations:read`, the `uuid` and the query. |
| 2 |  | Finds the request among those the requester may see and the target of the language. |
| 3 |  | Checks that the language is `done` and that its result has not expired, by the clock of the database. |
| 4 |  | For `format=json`, writes the request, the target (language, routes, `copied`, `untranslated`, `review`, number of items, fingerprint and size, content) and `expires_at`. |
| 5 | Receives `200` with the content and its content type. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 4 | Segments with `format` `vtt`, `srt` or `text`. | Writes WebVTT, SubRip or plain text, with their times. | Step 5 |
| A2 | 4 | A document with `format=text`. | Gives the document in its own format: plain text, Markdown or HTML. | Step 5 |
| A3 | 4 | Loose texts with `format=text`. | Gives the texts one per line. | Step 5 |
| A4 | 4 | The language left pieces broken. | `target.review` lists them in the JSON; the other formats carry the content only. | Step 5 |
| A5 | 2 | The requester holds `translations:read_all`. | Reads the result of any request. | Step 3 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `translations:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | `uuid` is not a uuid, or the query is not valid. | Answers `400`. | End |
| E3 | 2 | The request is not visible, or the language was not asked for. | Answers `404 not_found`. | End |
| E4 | 3 | The request or the language was canceled. | Answers `410 result_canceled`. | End |
| E5 | 3 | The language failed. | Answers `410 result_failed`. | End |
| E6 | 3 | The language is not done yet. | Answers `409 result_not_ready`. | End |
| E7 | 3 | The result passed its `expires_at`, also before the retention job deleted it. | Answers `410 result_expired`. | End |
| E8 | 4 | The format does not fit the content: WebVTT or SubRip for a document or texts. | Answers `422 format_unsupported`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-005 | Segments keep their times; documents keep their markup. |
| RN-008 | A requester sees only its own requests, unless it holds `translations:read_all`. |
| RN-009 | A result exists from the moment its language is done until `RESULT_RETENTION_HOURS` after it. |
| RN-023 | `review` lists the pieces left broken; empty when nothing was left. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `translations:read`. |
| RNF-007 | Results are deleted after `RESULT_RETENTION_HOURS`. |
| RNF-009 | The JSON follows `docs/api/openapi.yaml`; its fingerprint is that of the events. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Segments translated, read as JSON with their times | `tests/integration/translations.spec.ts:55` |
| S2 | A1 | Segments as WebVTT, SubRip and text | `tests/integration/translations.spec.ts:91` |
| S3 | A2 | A Markdown document in its own format | `tests/integration/translations.spec.ts:150` |
| S4 | A4 | `review` in the result of a language with broken pieces | `tests/integration/engine-answers.spec.ts:93` |
| S5 | E3, E6, E7 | `409` not ready, `404` language not asked for, `410` past its retention | `tests/integration/translations.spec.ts:296` |
| S6 | E7 | `410` at once past `expires_at`, before the retention job | `tests/integration/api-edges.spec.ts:342` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
