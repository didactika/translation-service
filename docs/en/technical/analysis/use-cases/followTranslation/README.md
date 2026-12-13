---
id: UC-005
name: followTranslation
title: Follow translations
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Follow translations — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranslation/README.md) | **Analysis** | [Design](../../../design/use-cases/followTranslation/README.md) | [Implementation](../../../implementation/use-cases/followTranslation/README.md) | [Tests](../../../implementation/use-cases/followTranslation/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/followTranslation/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Translations API | boundary | Reads one request or a page. |
| Request reader | control | Applies visibility and pagination. |
| Request views | control | Turns stored rows into what the API shows. |
| Request, Target | entity | The stored request and its languages. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The history of a request lists every status it went through, with its moment by the clock of the database.
