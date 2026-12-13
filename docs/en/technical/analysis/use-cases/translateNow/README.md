---
id: UC-001
name: translateNow
title: Translate short texts at once
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Translate short texts at once — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateNow/README.md) | **Analysis** | [Design](../../../design/use-cases/translateNow/README.md) | [Implementation](../../../implementation/use-cases/translateNow/README.md) | [Tests](../../../implementation/use-cases/translateNow/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/translateNow/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Translate API | boundary | Receives the texts and answers them translated. |
| Immediate translator | control | Checks the limits and calls the engine once. |
| Translation engine | boundary | Translates with the route of the pair. |
| Route | entity | The model that serves the pair, with its score. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

This is the only use case that calls the engine from the `api` process and the only one that does not go through the queue. Larger content goes through [Ask for a translation](../requestTranslation/README.md).
