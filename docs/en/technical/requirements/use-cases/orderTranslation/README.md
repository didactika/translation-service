---
id: UC-003
name: orderTranslation
title: Order a translation on the bus
actor: OrderingService
package: Messaging
status: draft
origin: code
sourceOfTruth: code
entryPoints: "{namespace}.translate_content, ORDER_INTAKE, main.subscriber, main.publisher"
requirement: RF-007, RF-008, RF-014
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
| Secondary actors | Operator, who receives `notification_generated` when an order cannot be applied. |
| Package | Messaging |
| Goal | Ask for a translation with a message and receive each language as an event. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | The order `<EVENT_NAMESPACE>.translate_content` on `EVENT_EXCHANGE`, read from `ORDER_QUEUE` |
| Requirement | RF-007, RF-008, RF-014 |
| Domain entities | Request, Content, Target, Result, Message, Job |

## Context

Another service, for example `example-requester`, works on the message bus. It sends `translate_content` and receives one `translation_completed` per language, with the whole content of that language and the pieces left for review, or one `translation_failed`, and a final `translation_request_completed`.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Ordering service | Every order applied once, and every outcome, language by language, as an event; the pieces to check named in the event. |
| Operator | An order that cannot be read is logged and never loops; one that cannot be applied raises an alert; a broken bus loses nothing. |
| Other services on the bus | Events name the request by `uuid` and `reference` only, signed when a signing key is set. |

## Preconditions

- The service runs the `subscriber`, the `worker` and the `publisher`, with `EVENTS_ENABLED=true`.
- The order carries `uuid`, `fired_at` and `request.uuid`.
- When the service checks signatures, the order is signed by a key trusted for its type.

## Postconditions

- Success: The request is stored once and every change is announced by an event saved with it; each done language reaches the ordering service in `translation_completed`, with `target.review`.
- Failure: An unreadable order is acknowledged and logged, never retried; content over the limits or that cannot be stored fails the request with `translation_failed`; an order out of attempts fails its request with `retries_exhausted`.
- Minimal guarantee: an event is published if and only if its change was saved; an order delivered twice does nothing twice.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Publishes `translate_content` with `uuid`, `fired_at`, `request`, `source_language`, `target_languages` and `content`. | The `subscriber` takes it from `ORDER_QUEUE`; the inbox records its message id. |
| 2 |  | Checks the signature, as `EVENT_SIGNATURE_CHECK` says. |
| 3 |  | Validates the order against its schema; fields it does not know are left out. |
| 4 |  | Records the order as an `ORDER_INTAKE` job, named by its `uuid`, with the orders that arrived with it, and acknowledges it once that is committed. |
| 5 |  | The `worker` claims a batch of up to 100 orders and applies them in one transaction, cancellations first, each order in a savepoint of its own. |
| 6 |  | Checks the content and its limits, and stores the request, its targets and its plan as in [Ask for a translation](../requestTranslation/README.md). |
| 7 |  | The work goes on in [Translate content](../translateContent/README.md); each change saves its event in the outbox in the same transaction. |
| 8 |  | The `publisher` sends the saved events with their routing key, signed when `EVENT_SIGNING_KEY_FILE` is set. |
| 9 | Receives `translation_started`, one `translation_completed` (in ordered parts, with `target.review`) or `translation_failed` per language, and `translation_request_completed`. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The broker delivers the same order again. | The inbox knows its message id; nothing is recorded twice. | End |
| A2 | 6 | The `request.uuid` is known already, whatever order and `fired_at` the orders come in. | Keeps the first request; creates nothing. | End |
| A3 | 9 | A language is larger than `EVENT_MAX_BYTES`. | `translation_completed` travels in ordered parts, each with the fingerprint of the whole. | End |
| A4 | 9 | Pieces of a language stayed broken. | Each part lists them in `target.review`; the language is still done. | End |
| A5 | 7 | The ordering service cancels the request. | [Cancel a translation](../cancelTranslation/README.md) applies; `translation_canceled` is published. | End |
| A6 | 8 | No queue is bound to the routing key of an event. | The publisher counts it as published. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 2 | With signature checks on, the order is unsigned, altered, or signed by a key not trusted for its type. | Acknowledges it, logs why and changes nothing. | End |
| E2 | 3 | The order does not follow its schema. | Acknowledges it, logs why and changes nothing. | End |
| E3 | 4 | The order holds NUL or half of a surrogate pair. | Records a cleaned copy once; the worker fails its request at once with `content_invalid` and `translation_failed`. | End |
| E4 | 4 | The order cannot be recorded. | The library sends it to `ORDER_RETRY_QUEUE` and, after `ORDER_MAX_ATTEMPTS`, to `ORDER_DEAD_LETTER_QUEUE`. | Step 1 or End |
| E5 | 6 | The content is over its limits or cannot be taken apart. | Stores the request `failed` with `content_too_large` or `content_invalid` and publishes `translation_failed`. | End |
| E6 | 5 | Applying an order fails. | Rolls back that order alone, which spends an attempt and comes back later; the others of the batch are kept. | Step 5 |
| E7 | E6 | An order runs out of `WORKER_MAX_ATTEMPTS`. | Its request fails with `retries_exhausted` and `translation_failed`, and `notification_generated` (`translation_job_failed`) is raised. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work. |
| RN-002 | Content over the limits is refused. |
| RN-011 | Each `translation_completed` carries the whole content of one language, in ordered parts when it does not fit in `EVENT_MAX_BYTES`. |
| RN-012 | An event is published if and only if its change was saved. |
| RN-017 | With signature checks on, an unsigned, altered or foreign order is rejected. |
| RN-023 | The pieces left broken become `target.review`, in every part of `translation_completed`. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-003 | An order is acknowledged only once recorded and applied in a transaction; a crash repeats it without doing it twice. |
| RNF-006 | Signatures are checked and set only when configured. |
| RNF-009 | Orders and events follow `docs/api/asyncapi.yaml`. |
| RNF-010 | A few broken pieces never cost the language its event. |

## Extension points

| Point | Use case |
| --- | --- |
| After step 6 | Includes [Translate content](../translateContent/README.md) (UC-004). |
| Any step while the request is worked on | [Cancel a translation](../cancelTranslation/README.md) (UC-007) through `cancel_translation`. |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow, A1 | One request and one plan however often the order arrives | `tests/integration/orders.spec.ts:107` |
| S2 | A2 | The first request of a `request.uuid` kept, whatever the order of delivery | `tests/integration/order-permutations.spec.ts:70` |
| S3 | A3 | A result too large for one event cut into ordered parts | `tests/integration/translations.spec.ts:308` |
| S4 | A4 | An answer whose broken items the engine names kept and listed for review | `tests/integration/engine-answers.spec.ts:93` |
| S5 | E1 | Only an order signed by a key trusted for its type is taken | `tests/integration/order-signatures.spec.ts:81` |
| S6 | E2 | An order off its schema acknowledged and ignored | `tests/integration/orders.spec.ts:157` |
| S7 | E3 | A message with NUL recorded once and acknowledged; its request failed at once | `tests/integration/orders.spec.ts:171`, `tests/integration/orders.spec.ts:204` |
| S8 | E5 | An order over the limits failed with an event | `tests/integration/orders.spec.ts:144` |
| S9 | E6 | Each order of a batch in a savepoint of its own | `tests/integration/orders.spec.ts:220` |
| S10 | E7 | An order out of attempts fails its request and raises an alert | `tests/integration/orders.spec.ts:245` |
| S11 | Step 8, A6 | Events sent once, signed; an event nobody listens to counted as published | `tests/integration/publisher.spec.ts:35`, `tests/integration/publisher.spec.ts:74` |
| S12 | Step 9 | Every event as AsyncAPI describes it | `tests/contract/asyncapi.spec.ts:118` |
| S13 | Step 3 | The same orders taken and refused as AsyncAPI says, field by field | `tests/contract/asyncapi.spec.ts:72` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### The order

![The order](./specification.svg)

### The outcome

![The outcome](./specification-outcome.svg)
