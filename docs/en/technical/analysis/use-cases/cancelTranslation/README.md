---
id: UC-007
name: cancelTranslation
title: Cancel a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancel a translation — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranslation/README.md) | **Analysis** | [Design](../../../design/use-cases/cancelTranslation/README.md) | [Implementation](../../../implementation/use-cases/cancelTranslation/README.md) | [Tests](../../../implementation/use-cases/cancelTranslation/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/cancelTranslation/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester, Ordering service | actor | Cancel over HTTP or by order. |
| Translations API, Order consumer | boundary | Receive the cancellation. |
| Request intake | control | Checks that the caller asked for the request, or applies the cancellations of a batch first; stores a request not known yet as canceled. |
| Request ledger | control | Locks the request, cancels it while it is worked on and closes its work. |
| Request, Target, Block, Result, Job, Message | entity | What the cancellation changes, erases or tells. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3, 4, 5, 6, 7 |
| A1: by order | 1b, 2b, then 3 to 7 |
| A2, A4: already ended | 3 changes nothing |
| A3: before its order | 2b creates the request canceled; 7 |
| E3 | 2 finds it not owned; `404` |

## Notes

The request row is locked before anything else, so a cancellation and the end of a language never both win.
