---
id: UC-009
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operate the service — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | **Analysis** | [Design](../../../design/use-cases/operateService/README.md) | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/operateService/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Operator | actor | Reads health, figures and counters; answers the alerts. |
| Operations API, Routes API | boundary | Health, queue, metrics and engine capacity. |
| Engine metrics API | boundary | Its own counters at `/metrics`, the broken translations among them. |
| JobController | control | Computes the figures from the queue, the calls to the engine and the metrics of the bus. |
| Worker, Retention runner | control | Run the retention when idle, and fail what a failed job belongs to. |
| Request ledger, Event outbox | control | Fail the language or request of a failed job and save `notification_generated`. |
| Job, Request, Result, Message | entity | What is counted, deleted or told. |

## Collaboration

### What the operator reads

![What the operator reads](./collaboration.svg)

### What the worker does on its own

![What the worker does on its own](./collaboration-background.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 4; retention: 1 to 3 of the background view |
| A1: a job FAILED | 4, 5, 6 of the background view |
| A2: order undeliverable | 6 of the background view, from the publisher |
| A3: broken translations grow | 4 |
| E1, E2: database, credential | 2 answers `503` or refuses |
| E3: engine away | 1b answers `503` |
| E4: no engine token | 4 is refused |

## Notes

The retention runs as ordinary jobs of the queue, so it shares workers, leases and attempts with the rest of the work.
