---
id: UC-008
name: listRoutes
title: List the routes and languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 List the routes and languages — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listRoutes/README.md) | **Analysis** | [Design](../../../design/use-cases/listRoutes/README.md) | [Implementation](../../../implementation/use-cases/listRoutes/README.md) | [Tests](../../../implementation/use-cases/listRoutes/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/listRoutes/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Routes API | boundary | Answers routes and languages. |
| Engine client | control | Calls the engine. |
| Translation engine | boundary | Knows its catalogue. |
| Route | entity | A pair, its model and its score. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

Every route is one model: the service never translates in two steps through a third language.
