---
id: UC-002
name: requestTranslation
title: Ask for a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Ask for a translation — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranslation/README.md) | **Analysis** | [Design](../../../design/use-cases/requestTranslation/README.md) | [Implementation](../../../implementation/use-cases/requestTranslation/README.md) | [Tests](../../../implementation/use-cases/requestTranslation/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/requestTranslation/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Translations API | boundary | Receives the request. |
| Request intake | control | Checks limits, applies idempotence and stores. |
| Request, Target, Job | entity | The request, one entry per language and the plan job. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

Each piece of content may carry its own `language`; a piece without one is in the main language. That is what lets a text with a passage in another language be translated correctly.
