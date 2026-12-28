---
id: UC-007
name: cancelTranslation
title: Cancel a translation
actor: Requester, OrderingService
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: DELETE /v1/translations/:uuid, {namespace}.cancel_translation
requirement: RF-009, RF-007
includes: 
extends: 
---

# UC-007 Cancel a translation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/cancelTranslation/README.md) | [Design](../../../design/use-cases/cancelTranslation/README.md) | [Implementation](../../../implementation/use-cases/cancelTranslation/README.md) | [Tests](../../../implementation/use-cases/cancelTranslation/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester, Ordering service |
| Secondary actors | None. |
| Package | Requests |
| Goal | Stop a request that is still being worked on and erase what it left. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `DELETE /v1/translations/{uuid}`, or the order `<EVENT_NAMESPACE>.cancel_translation` |
| Requirement | RF-009, RF-007 |
| Domain entities | Request, Target, Block, Result, Job, Message |

## Context

A requester no longer needs a translation, or an ordering service withdraws its order. The cancellation stops the work of a request still being worked on and erases its content, its blocks and the results of the languages already done. A request that ended keeps its status and its results. On the bus a cancellation may even arrive before its order, which then creates no work.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester, Ordering service | The work stops at once; one event says it was canceled; a translation that already ended is never lost. |
| Other requesters | Nobody else can cancel their requests, not even with `translations:read_all`. |
| Operator | No job, engine call or content is left behind. |

## Preconditions

- Over HTTP, the requester holds `translations:write` and asked for the request itself.
- On the bus, `cancel_translation` carries `uuid`, `fired_at` and `request.uuid` and passes the checks of [Order a translation](../orderTranslation/README.md).

## Postconditions

- Success: The request is `canceled` with the step in its history; its open languages are `canceled`, its open blocks `canceled` and their texts erased, its queued jobs (the plan included) withdrawn, its engine calls closed, its content and results deleted, and `translation_canceled` is published, in one transaction.
- Failure: A request that already ended stays as it is, with its results, and nothing is published.
- Minimal guarantee: a cancellation and the end of a language never both win; the answer of a block that was running is dropped.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `DELETE /v1/translations/{uuid}`. | Identifies the credential, checks `translations:write`, the `uuid` and that there is no query. |
| 2 |  | Finds the request and checks that the caller asked for it. |
| 3 |  | Locks the request and moves it to `canceled` only if it is `queued`, `planning` or `translating`, erasing its content. |
| 4 |  | In the same transaction cancels its open languages and blocks, erases the texts of the blocks, closes the open calls to the engine, withdraws its queued jobs, deletes its results and saves `translation_canceled`. |
| 5 |  | Records `cancel_translation` in the audit log. |
| 6 | Receives `202` with the request. | A block that was running finds the request canceled when it saves and its answer is dropped. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The ordering service publishes `cancel_translation`. | The worker applies it with the cancellations of its batch, before the new requests, and runs steps 3 and 4. | Step 6 |
| A2 | 3 | The request already ended: completed, partially completed, failed or canceled. | Leaves it as it is, with its results, and publishes nothing; over HTTP answers `202` with the request. | End |
| A3 | A1 | `cancel_translation` arrives before its `translate_content`. | Stores the request `canceled` ("canceled before it arrived") and publishes `translation_canceled`; the order, when it arrives, creates no work. | End |
| A4 | 1 | The same request is canceled several times at once. | One cancellation wins; the others find it ended. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `translations:write`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | `uuid` is not a uuid, or there is a query parameter. | Answers `400`. | End |
| E3 | 2 | The request does not exist or belongs to another requester, also when the caller holds `translations:read_all`. | Answers `404 not_found` and changes nothing. | End |
| E4 | A1 | The order does not follow its schema or its signature does not hold. | Acknowledged and logged; nothing changes. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-010 | A cancellation that arrives before its request leaves the request canceled, with `translation_canceled`, and the request creates no work when it arrives. |
| RN-015 | The content of a request is erased when the request ends. |
| RN-021 | Only a request still being worked on can be canceled; one that ended keeps its results. |
| RN-022 | Every change locks the request first. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-003 | The status change, the closing of the work and the event are one transaction. |
| RNF-005 | Over HTTP the route needs `translations:write` and the request of the caller. |
| RNF-007 | Content and results are erased. |

## Extension points

None. A cancellation may arrive at any step of [Translate content](../translateContent/README.md); that use case lists it among its extension points.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Request canceled, what is left erased, blocks not started skipped | `tests/integration/translations.spec.ts:230` |
| S2 | A2 | An ended translation left as it is, results included | `tests/integration/api-edges.spec.ts:328`, `tests/integration/request-lifecycle.spec.ts:69` |
| S3 | A1 and A3 | Canceled whichever order arrives first | `tests/integration/orders.spec.ts:126` |
| S4 | A3 | One `translation_canceled` and no work left, whatever the order and `fired_at` | `tests/integration/order-permutations.spec.ts:40` |
| S5 | A2, by order | Nothing changes when a cancellation arrives after the translation ended | `tests/integration/order-permutations.spec.ts:98` |
| S6 | A4 | Canceled once; every queued job withdrawn, the plan included | `tests/integration/api-edges.spec.ts:289` |
| S7 | Step 6 | The answer of a block being translated dropped | `tests/integration/api-edges.spec.ts:302` |
| S8 | E3 | The cancellation of a request of another refused, also with `read_all` | `tests/integration/api-edges.spec.ts:252` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
