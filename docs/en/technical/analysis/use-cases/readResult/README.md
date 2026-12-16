---
id: UC-006
name: readResult
title: Read a translated result
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Read a translated result — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | **Analysis** | [Design](../../../design/use-cases/readResult/README.md) | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/readResult/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Translations API | boundary | Returns the result. |
| Request reader | control | Checks the language, its status and its expiry. |
| Timed-text formats | control | Writes WebVTT, SubRip and text. |
| Target, Result | entity | The language and its content. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The fingerprint of a result is computed on its canonical JSON, so every reader gets the same one whatever the order of the keys.
