---
id: UC-007
name: cancelTranslation
title: Cancel a translation
actor: Requester, Ordering service
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-009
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
| Package | Requests |
| Goal | Stop a request and erase its content and results. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-009 |
| Domain entities | Request, Target, Block, Result |

## Context

A requester no longer needs the translation, or an ordering service withdraws its order. The cancellation stops what has not started and erases the content, the blocks and every result of the request.

## Preconditions

- Over HTTP, the requester holds `translations:write` and may see the request.
- On the bus, `cancel_translation` carries `request.uuid`.

## Postconditions

- Success: The request is `canceled`, its open languages are canceled, its content, blocks and results are erased and `translation_canceled` is published.
- Failure: A request already canceled stays as it is.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `DELETE /v1/translations/{uuid}` or the order `cancel_translation`. | Moves the request to `canceled` whatever its status, unless it already was. |
| 2 |  | Cancels the open languages and erases content, blocks and results, in the same transaction. |
| 3 | Receives `202` with the request, or `translation_canceled`. | Jobs still queued find the request canceled and are skipped. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request is already canceled. | Answers with the request as it is. | End |
| A2 | 1 | `cancel_translation` arrives before its `translate_content`. | Stores the request as canceled; the order, when it arrives, creates no work. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-010 | A cancellation that arrives before its request leaves the request canceled. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
