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
| Requester | actor | Reads one request or a page of them. |
| Translations API | boundary | Checks the credential, the scope and the query. |
| RequestController | control | Applies visibility, filters and pagination by number or by cursor. |
| Request views | control | Turns a request and its targets into what the API shows, `review` included. |
| Request, Target | entity | The stored request and its languages. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 5 |
| A1: `translations:read_all` | 3 without the filter of the owner |
| A2: review | 5 shows the `review` of each target |
| E1, E2, E4: credential, rate, uuid, query | 1 or 2 refused |
| E3: request of another requester | 3 finds nothing; `404` |

## Notes

A list read by cursor is never counted, so a long list costs the same on every page.
