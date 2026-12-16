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
| Requester | actor | Asks for the result of one language in a format. |
| Translations API | boundary | Checks the credential, the scope and the query; returns the content with its content type. |
| Request reader | control | Checks visibility, the status of the language and the expiry of its result. |
| Request views | control | Writes the JSON result, with `review`. |
| Timed text formats | control | Writes WebVTT, SubRip and text for segments. |
| Request, Target, Result | entity | The request, its language with its `review`, and its stored content. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow, A4 | 1 to 6 |
| A1-A3 | 1 to 5, then 7 or the content as it is |
| E3-E7 | 3 or 4 refused |
| E8 | 7 refused for a document or texts |

## Notes

The fingerprint is computed on the canonical JSON of the content, so it matches the events. `review` travels in the JSON only.
