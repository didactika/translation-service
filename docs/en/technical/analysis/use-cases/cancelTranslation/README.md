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
| Translations API, Order consumer | boundary | Receive the cancellation. |
| Request ledger | control | The only place that changes the status of a request or a language. |
| Request, Target, Result | entity | What the cancellation changes or erases. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

Every runner checks the status in the same statement that changes it, so a block that ends while the request is canceled saves nothing.
