---
id: UC-003
name: orderTranslation
title: Order a translation on the bus
actor: Ordering service
package: Messaging
status: draft
origin: code
sourceOfTruth: code
requirement: RF-007, RF-008
includes: translateContent
extends: 
---

# UC-003 Order a translation on the bus

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/orderTranslation/README.md) | [Design](../../../design/use-cases/orderTranslation/README.md) | [Implementation](../../../implementation/use-cases/orderTranslation/README.md) | [Tests](../../../implementation/use-cases/orderTranslation/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Ordering service |
| Package | Messaging |
| Goal | Ask for a translation with a message and receive each language as an event. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-007, RF-008 |
| Domain entities | Request, Message, Result |

## Context

Another service, for example one that makes subtitles, works on the message bus. It sends `translate_content` and receives one `translation_completed` per language, with the whole content of that language, and a final `translation_request_completed`.

## Preconditions

- The service runs the `subscriber` and the `publisher`, with `EVENTS_ENABLED=true`.
- The order carries `uuid`, `fired_at` and `request.uuid`.
- When the service checks signatures, the order is signed by a trusted key.

## Postconditions

- Success: The request is stored once and every change is announced by an event saved with it.
- Failure: An unreadable order is acknowledged and logged, never retried; content over the limits fails the request with `translation_failed`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Publishes `translate_content` with the request, the languages and the content. | Records the order in the inbox, so that a repeated delivery does nothing. |
| 2 |  | Checks the signature, as `EVENT_SIGNATURE_CHECK` says. |
| 3 |  | Stores the request as in [Ask for a translation](../requestTranslation/README.md). |
| 4 |  | Continues with [Translate content](../translateContent/README.md); each change saves its event in the outbox in the same transaction. |
| 5 | Receives `translation_started`, one `translation_completed` or `translation_failed` per language, and `translation_request_completed`. | The `publisher` sends the saved events with their routing key, signed when a signing key is set. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The order does not follow its schema, its signature is missing or wrong, or it was seen before. | Acknowledges it and logs why; nothing changes. | End |
| A2 | 3 | The content is over its limits. | Stores the request as failed and publishes `translation_failed`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work. |
| RN-011 | Each `translation_completed` carries the whole content of one language, in ordered parts when it does not fit in `EVENT_MAX_BYTES`. |
| RN-012 | An event is published if and only if its change was saved. |
| RN-017 | With signature checks on, an unsigned, altered or foreign order is rejected. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
