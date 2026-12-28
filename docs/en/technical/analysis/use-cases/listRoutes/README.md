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
| Requester | actor | Asks for the routes or the languages. |
| Routes API | boundary | Checks the credential and the scope; answers the list. |
| RouteController | control | Calls the engine and tells when it does not answer. |
| Translation engine | boundary | Knows its routes. |
| Route | entity | A pair with its model and score. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 5 |
| A1: languages | 5 |
| E1: credential, scope, rate | 1 refused |
| E2: engine away | 3 fails; 5 answers `503 engine_unavailable` |

## Notes

The lists are read from the engine on every call, so they always match the models it runs.
