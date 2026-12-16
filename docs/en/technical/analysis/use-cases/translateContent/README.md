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
| Assembly runner | control | Puts a language back together, turns the broken positions into its `review`, stores its result and publishes it. |
| Request ledger | control | Changes the status of the request and its languages, closes the request when its last language ends. |
| Request, Target, Block, Result | entity | What is stored at each step; `Block.broken` and `Target.review` hold the pieces left for review. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 15 |
| A1: no route | 4 fails the target |
| A2: nothing to translate | 5 queues the assembly at once |
| A3: a few broken | 9 leaves them empty and names them; 10 writes them on the block |
| A4: review | 12 turns them into `review` |
| A5-A7: engine full, away, failing | 3 or 8 answer an error; 8a decides |
| A8, E3: answer not kept | 10 refuses it; the block asks again, then fails the language |
| E2: every text broken | 9 fails the call; the language fails |
| E1, E4-E6 | the ledger fails the request or the language |

## Notes

Every runner locks the request before it changes it, so a job that arrives after its request or language ended does nothing and is skipped with its reason. A few broken pieces never fail a language: the block keeps their positions and the assembly lists them.
