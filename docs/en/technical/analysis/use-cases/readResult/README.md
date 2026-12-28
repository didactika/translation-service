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
| RequestController | control | Checks visibility, the status of the language and the expiry of its result. |
| Request views | control | Writes the JSON result, with `review`. |
| Timed text formats | control | Writes WebVTT, SubRip and text for segments. |
| Request, Target, Result | entity | The request, its language with its `review`, and its stored content. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 6 |
| A1, A2, A3: subtitles or text | 1 to 5, then 7 or the content as it is |
| A4: review | 6 |
| A5: `translations:read_all` | 3 finds any request |
| E1, E2: credential, query | 2 refused |
| E3: not visible or not asked for | 3 or 4 answer `404` |
| E4, E5, E6: canceled, failed, not done | 4 refuses |
| E7: past its retention | 5 finds no live result; `410` |
| E8: format that does not fit | 7 refuses; `422` |

## Notes

The fingerprint is computed on the canonical JSON of the content, so it matches the events. `review` travels in the JSON only.
