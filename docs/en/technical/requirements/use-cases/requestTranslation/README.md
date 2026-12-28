---
id: UC-002
name: requestTranslation
title: Ask for a translation
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/translations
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
| Secondary actors | None. |
| Package | Requests |
| Goal | Have loose texts, timed segments or a whole document translated into one or more languages. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `POST /v1/translations` |
| Requirement | RF-002 |
| Domain entities | Request, Content, Target, Job, Credential |

## Context

An application has timed segments, a document or many texts to translate into several languages. It asks once, with the main language of the content and the target languages, and follows the request, or reads each language as soon as it is done. Asking is idempotent, so a client not sure its request arrived can send it again with the same `request.uuid`.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | One request per `request.uuid`; a refusal at once, with nothing stored, when the body or the content is not acceptable. |
| Other requesters | Their `request.uuid` can never be taken. |
| Operator | Content over the limits never reaches the queue; every request created leaves an audit entry without content. |

## Preconditions

- The requester holds `translations:write` and is within the rate limits.

## Postconditions

- Success: One request exists in `queued`, with one target per language in `pending` and its `TRANSLATION_PLAN` job queued; the audit log has `request_translation`. Or the request already stored under the same `request.uuid` by the same requester is returned.
- Failure: Nothing is stored; the answer is a problem document.
- Minimal guarantee: there is never more than one request for one `request.uuid`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `POST /v1/translations` with `source_language`, `target_languages`, `content` (`texts`, `segments` or `document` in `plain`, `markdown` or `html`) and, optionally, `request.uuid`, `reference` and `priority`. | Identifies the credential, checks `translations:write` and that there is no query. |
| 2 |  | Validates the body against its schema, lower-cases the language codes and removes repeated target languages. |
| 3 |  | Checks that the content can be stored and taken apart into pieces. |
| 4 |  | Checks the limits: `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` and `UNIT_MAX_CHARACTERS`. |
| 5 |  | In one transaction stores the request in `queued`, one target per language in `pending` and `TRANSLATION_PLAN`, ahead of the orders of the bus, by its priority. |
| 6 |  | Records `request_translation` in the audit log. |
| 7 | Receives `201` with the request and its targets. |  |
| 8 |  | The work goes on in [Translate content](../translateContent/README.md). |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 5 | The same requester already sent this `request.uuid`. | Answers `200` with the stored request; creates no work. | End |
| A2 | 5 | The same `request.uuid` is sent several times at once. | Exactly one call stores it; the others find it and answer `200`, or `409` for another requester. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `translations:write`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1, 2 | A query parameter, a body that is not JSON, too large, or off the schema. | Answers `400`, `413` or `415`; nothing is stored. | End |
| E3 | 3 | The content holds NUL or half of a surrogate pair, or cannot be taken apart. | Answers `422 content_invalid`; nothing is stored. | End |
| E4 | 4 | The content is over a limit. | Answers `422 content_too_large`; nothing is stored. | End |
| E5 | 5 | Another requester used this `request.uuid`. | Answers `409 request_uuid_taken`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work; one used by another requester is refused. |
| RN-002 | Content over `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` or `MAX_TARGETS` is refused. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `translations:write`. |
| RNF-007 | The audit entry holds who, what and the `uuid`, never the content. |
| RNF-009 | The body, the answers and the problems follow `docs/api/openapi.yaml`. |

## Extension points

| Point | Use case |
| --- | --- |
| After step 7 | Includes [Translate content](../translateContent/README.md) (UC-004). |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Segments translated into several languages, keeping their times | `tests/integration/translations.spec.ts:55` |
| S2 | A1 and E5 | `201`, `200`, `409 request_uuid_taken`; one plan only | `tests/integration/translations.spec.ts:249` |
| S3 | A2 | One request when the same `request.uuid` is asked for at once | `tests/integration/api-edges.spec.ts:276` |
| S4 | E2 and E4 | Content over its limits and bodies off the schema refused | `tests/integration/translations.spec.ts:259`, `tests/integration/api-edges.spec.ts:60` |
| S5 | E2 | `415`, `400` for broken JSON and `413` above the limit | `tests/integration/api-edges.spec.ts:111` |
| S6 | E3 | Content that cannot be stored refused with `422 content_invalid`, never `500` | `tests/integration/request-lifecycle.spec.ts:50`, `tests/integration/api-edges.spec.ts:367` |
| S7 | E1 | `401` and `403` | `tests/integration/api-edges.spec.ts:194` |
| S8 | E5 | A `request.uuid` of another requester refused, also with `translations:read_all` | `tests/integration/api-edges.spec.ts:252` |
| S9 | Step 2 | Texts as strings or objects; repeated target languages removed | `tests/unit/content.spec.ts:155` |
| S10 | Step 5 | Requests of the API ahead of the orders, by priority | `tests/unit/queue-priority.spec.ts:5` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
