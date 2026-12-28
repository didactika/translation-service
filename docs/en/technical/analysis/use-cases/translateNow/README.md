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
| Requester | actor | Sends a few texts and waits. |
| Translate API | boundary | Checks the credential, the scope and the body; answers the texts and the route. |
| TranslateNowController | control | Checks the limits, copies a pair of one language, and makes one urgent call to the engine. |
| Translation engine | boundary | Translates the texts by the route of the pair. |
| Broken check | control | Translates again what looks broken; keeps what the model wrote for what stays broken and names it, so the call never fails for broken texts. |
| Route | entity | The model and score of the pair. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 6 |
| A1: same language | 2 answers at once with the route `copy` |
| A2, A3: texts stay broken | 4 keeps them as written; 6 names them in `errors` |
| E1, E2, E3: credential, body, limits | 1 or 2 refused |
| E4, E5, E6: engine busy, away, no route | 3 fails; 6 answers `503` or `422` |

## Notes

Nothing is stored: the call to the engine is the whole use case. It is urgent, so it waits a short while for a slot instead of being refused at once like a block.
