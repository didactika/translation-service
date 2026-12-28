---
id: UC-009
name: operateService
title: Operate the service
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.api, RETENTION_CLEANUP, GET /v1/operations/queue, GET /v1/operations/metrics, GET /v1/operations/engine, GET /health/live, GET /health/ready
requirement: RF-011, RF-012, RF-014
includes: 
extends: 
---

# UC-009 Operate the service

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/operateService/README.md) | [Design](../../../design/use-cases/operateService/README.md) | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Operator |
| Secondary actors | The orchestrator that probes the health routes; whoever listens to `notification_generated`. |
| Package | Operations |
| Goal | Watch the queue, the engine and the health, answer the alerts, and keep data within its retention. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | The operator reads a route of operations; the `worker` finds itself idle (retention every `RETENTION_INTERVAL_MS`); a job ends in `FAILED`; an order of the outbox nobody takes grows too old. |
| Requirement | RF-011, RF-012, RF-014 |
| Domain entities | Job, Request, Result, Message |

## Context

Whoever runs the service checks that it is alive and ready, how much work is waiting and how long it takes, how full the engine is and how often its translations come out broken. The service deletes old data by itself and raises an alert when work fails for good.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Operator | Figures that are cheap to read; one alert per job that failed for good; data deleted on time. |
| Requesters | Results and content are not kept longer than promised. |
| Orchestrator | Health answers that never wait on the rate limit. |

## Preconditions

- For the operations routes, a credential with `operations:read`. The health routes are open.
- For the counters of the engine, access to its internal network and its token.

## Postconditions

- Success: The operator has the figures; old data is deleted; failed work is reported.
- Failure: A database that does not answer makes `/health/ready` answer `503`; an engine that does not answer makes `/v1/operations/engine` answer `503`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Reads `/health/live` and `/health/ready`. | Answers that the process lives, and whether the database answers. |
| 2 | Reads `/v1/operations/queue`. | Counts the jobs pending, processing, retrying and failed, by type, reusing the count for a few seconds. |
| 3 | Reads `/v1/operations/metrics`, as JSON or, with `Accept: text/plain`, as Prometheus text. | Answers the messages of the last hour, the queue, and the calls to the engine of the last hour by operation. |
| 4 | Reads `/v1/operations/engine`. | Answers the slots, threads, batch, memory budget, models and languages of the engine. |
| 5 | Reads `/metrics` of the engine, with its token. | The engine answers its counters, among them the translations made again because they looked broken (`translation_engine_retranslated_total`) and those that stayed broken (`translation_engine_broken_total`). |
| 6 |  | Every `RETENTION_INTERVAL_MS` the idle worker queues one `RETENTION_CLEANUP` per target, which deletes what passed its retention in batches. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 6 | A job ends in `FAILED`. | Fails its language (block, assembly), its request (plan) or the request of its order, and publishes `notification_generated` (`translation_job_failed`) in the same transaction. | End |
| A2 | 6 | An order of the outbox no queue takes stays past `OUTBOX_ORDER_MAX_AGE_MS`. | Sets it aside and publishes `notification_generated` (`order_undeliverable`). | End |
| A3 | 5 | `translation_engine_broken_total` grows. | The pieces left are in the `review` of each done language (UC-005, UC-006); a language fails only when a whole call is broken. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | The database does not answer. | `/health/ready` answers `503`. | End |
| E2 | 2, 3, 4 | No valid credential, no `operations:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E3 | 4 | The engine does not answer. | Answers `503 engine_unavailable`. | End |
| E4 | 5 | No engine token. | The engine answers `401`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-009 | A result exists until `RESULT_RETENTION_HOURS` after its language is done. |
| RN-013 | A job that runs out of attempts fails its language or its request and raises `notification_generated`. |
| RN-020 | Broken items the engine names are kept and listed, not failed. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The operations routes need `operations:read`; health is open and never rate limited. |
| RNF-007 | The retention deletes results, requests and logs on time. |
| RNF-008 | Each process validates its variables at start and lists every problem. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Step 4 | The capacity of the engine | `tests/integration/translations.spec.ts:330` |
| S2 | Step 6 | Every target swept past its retention | `tests/integration/worker.spec.ts:31` |
| S3 | A1 | A block out of attempts fails its language, closes the request and raises the alert | `tests/integration/worker.spec.ts:67` |
| S4 | A1 | A plan out of attempts fails the whole request | `tests/integration/worker.spec.ts:98` |
| S5 | A1 | A job that keeps asking to be tried again gives up at the ceiling | `tests/integration/worker.spec.ts:111` |
| S6 | A2 | An order no queue takes given up past `OUTBOX_ORDER_MAX_AGE_MS`, with an alert | `tests/integration/publisher.spec.ts:95` |
| S7 | E2, health | Identities counted apart; health never counted | `tests/integration/rate-limits.spec.ts:34` |
| S8 | Step 3 | An index on when each call last changed, for retention and metrics | `tests/integration/request-lifecycle.spec.ts:132` |
| S9 | All | Every route in the contract, and no other | `tests/contract/openapi.spec.ts:122` |
| S10 | Step 5 | The counters of broken translations | not covered |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### What the operator reads

![What the operator reads](./specification-watch.svg)

### What the service does on its own

![What the service does on its own](./specification.svg)
