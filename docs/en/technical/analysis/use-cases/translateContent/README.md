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
| Worker | boundary | Takes the jobs of the queue and routes each type to its runner; shares the slots between requests. |
| Plan runner | control | Asks the engine for its routes and plans every language into blocks. |
| Content units | control | Takes the content apart into pieces in their language, and puts the translations back. |
| Block runner | control | Sends one block to the engine; keeps an answer with one translation per item and the positions reported broken; asks again for an answer it cannot keep. |
| Engine outcomes | control | Decides whether a failed call waits, retries or fails the language. |
| Translation engine | boundary | Translates the items of a block by the route of their pair. |
| Broken check | control | Finds translations that look broken, translates them again forbidding repetition, leaves empty those that stay broken and names them; fails the call when every text is broken. |
| ResultController | control | Puts a language back together, turns the broken positions into its `review`, stores its result and publishes it. |
| Request ledger | control | Changes the status of the request and its languages, closes the request when its last language ends. |
| Request, Target, Block, Result | entity | What is stored at each step; `Block.broken` and `Target.review` hold the pieces left for review. |

## Collaboration

### The plan

![The plan](./collaboration.svg)

### The blocks

![The blocks](./collaboration-blocks.svg)

### The assembly

![The assembly](./collaboration-assembly.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | plan 1 to 5, blocks 1 to 6, assembly 1 to 6 |
| A1, A2: no route, nothing to translate | plan 4 |
| A3, A4: broken items, review | blocks 5, then assembly 2 |
| A5, A6, A7: engine full, away, failing | plan 3 or blocks 4 decides |
| A8: answer not kept; A9: request ended | blocks 6; blocks 1 skips |
| E1: refused routes | plan 3 |
| E2, E3, E4: the language fails | blocks 4, 5 or 6 |
| E5, E6: the result | assembly 2 or 3 |

## Notes

Every runner locks the request before it changes it, so a job that arrives after its request or language ended does nothing and is skipped with its reason. A few broken pieces never fail a language: the block keeps their positions and the assembly lists them.
