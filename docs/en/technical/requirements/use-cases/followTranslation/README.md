---
id: UC-005
name: followTranslation
title: Follow translations
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/translations, GET /v1/translations/:uuid
requirement: RF-005, RF-014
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
| Secondary actors | None. |
| Package | Requests |
| Goal | Know where a request and each of its languages are, and find one's own requests. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `GET /v1/translations/{uuid}` or `GET /v1/translations` |
| Requirement | RF-005, RF-014 |
| Domain entities | Request, Target |

## Context

A requester that does not listen to the bus reads the status of a request, what it waits for, its history and each target language with its progress, its counts and the pieces left for review, or lists its requests to find one by its `reference`.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | To see each language as it moves, why one failed, which pieces to check, and to find its requests by `reference`. |
| Other requesters | Their requests stay invisible: another request answers `404`. |
| Operator, with `translations:read_all` | To read every request, to help a requester. |

## Preconditions

- The requester holds `translations:read` and is within the rate limits.

## Postconditions

- Success: The requester sees the request or the page asked for. Nothing changes.
- Failure: A request of another requester answers `404`; a query that is not valid answers `400`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/translations/{uuid}`. | Identifies the credential, checks `translations:read`, that `uuid` is a uuid and that there is no query. |
| 2 |  | Finds the request among those the requester may see, with its targets in alphabetical order. |
| 3 | Receives `200` with the request. | Answers the status, `waiting_for`, the languages, the size of the content, the history, the failure, and each target with its status, blocks done and total, `copied`, `untranslated`, `review`, routes and failure. |
| 4 | Sends `GET /v1/translations` with `status`, `reference`, `limit` and `page`. | Validates the query and answers the newest requests first, one page in HAL with `data`, `pagination` and `_links`. |
| 5 | Sends the same query with `cursor` set to the next cursor of a page. | Reads the next page after the position of the cursor, without counting the list, and answers it with the next cursor while there is more. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 2 | The requester holds `translations:read_all`. | Finds the request whoever asked for it; the list shows every request. | Step 3 |
| A2 | 3 | A done language left pieces broken. | Its target lists them in `review`, `[{index, reason: "broken"}]`; empty otherwise. | Step 3 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1, 4 | No valid credential, no `translations:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | `uuid` is not a uuid, or there is a query parameter. | Answers `400`. | End |
| E3 | 2 | The request does not exist or belongs to another requester. | Answers `404 not_found`. | End |
| E4 | 4, 5 | An unknown filter or status, a page or limit out of the contract, both `page` and `cursor`, or a cursor not written by the service. | Answers `400 invalid_request`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-008 | A requester sees only its own requests, unless it holds `translations:read_all`. |
| RN-023 | `review` lists the pieces left broken, in order; empty when nothing was left. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The routes need `translations:read`. |
| RNF-009 | The answers follow `docs/api/openapi.yaml`; lists are HAL pages. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | The request says what it waits for; a list read by cursor is not counted | `tests/integration/request-lifecycle.spec.ts:118` |
| S2 | Steps 4 and 5, E3, A1 | Lists by status and by reference, page by page; each requester only its own | `tests/integration/translations.spec.ts:270` |
| S3 | A2 | `review` of a target with broken pieces | `tests/integration/engine-answers.spec.ts:93` |
| S4 | E4 | Pages, limits, filters and cursors outside the contract refused | `tests/integration/api-edges.spec.ts:145` |
| S5 | Steps 4 and 5 | The HAL shape on every page, past the end and by cursor | `tests/integration/api-edges.spec.ts:168` |
| S6 | E4 | Cursors written and read; foreign ones refused | `tests/unit/shared.spec.ts:35` |
| S7 | E2 | Query parameters a route does not take refused | `tests/integration/api-edges.spec.ts:128` |
| S8 | All | Every operation as the contract describes | `tests/contract/openapi.spec.ts:51` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
