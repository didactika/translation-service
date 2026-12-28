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
| RequestController | control | Checks that the caller asked for the request, or applies the cancellations of a batch first; stores a request not known yet as canceled. |
| Request ledger | control | Locks the request, cancels it while it is worked on and closes its work. |
| Request, Target, Block, Result, Job, Message | entity | What the cancellation changes, erases or tells. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 9 |
| A1: by order | 1b, 2b, then 3 to 9 |
| A2: already ended | 4 changes nothing |
| A3: before its order | 4b creates it canceled; 9 |
| A4: several at once | one wins at 3 |
| E1, E2, E3: credential, uuid, not owned | 1 or 2 refused |
| E4: order not readable | 2b is acknowledged |

## Notes

The request row is locked before anything else, so a cancellation and the end of a language never both win.
