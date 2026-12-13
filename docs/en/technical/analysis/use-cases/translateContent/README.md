---
id: UC-004
name: translateContent
title: Translate content
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Translate content — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateContent/README.md) | **Analysis** | [Design](../../../design/use-cases/translateContent/README.md) | [Implementation](../../../implementation/use-cases/translateContent/README.md) | [Tests](../../../implementation/use-cases/translateContent/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/translateContent/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Worker | boundary | Takes the jobs of the queue. |
| Plan runner, Content units, Block planner | control | Turn the content into pieces and blocks per language. |
| Block runner | control | Has one block translated. |
| Assembly runner | control | Rebuilds the content of a language. |
| Request ledger | control | Fails or closes targets and requests. |
| Translation engine | boundary | Translates with the route of each pair. |
| Target, Block, Result | entity | What is stored at each step. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

A block keeps the positions of its pieces in the content, not their text. The engine translates again what looks broken (loops, debris) and refuses with `translation_broken` only when it cannot produce a usable translation.
