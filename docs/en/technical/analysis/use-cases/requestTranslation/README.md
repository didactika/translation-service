---
id: UC-002
name: requestTranslation
title: Ask for a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Ask for a translation — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranslation/README.md) | **Analysis** | [Design](../../../design/use-cases/requestTranslation/README.md) | [Implementation](../../../implementation/use-cases/requestTranslation/README.md) | [Tests](../../../implementation/use-cases/requestTranslation/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/requestTranslation/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester | actor | Asks with a content and its languages. |
| Translations API | boundary | Checks the credential, the scope and the body; answers the request with its targets. |
| RequestController | control | Checks the content and its limits, applies idempotence and stores the request with its targets and its plan. |
| Content units | control | Takes the content apart into pieces, to check it and count them. |
| Request, Target, Job | entity | The stored request, one target per language, the job that plans it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 6 |
| A1, A2: repeated `request.uuid` | 4 finds it; `200` |
| E1, E2: credential, query, body | 1 or 2 refused |
| E3, E4: content not acceptable | 3 refuses; `422` |
| E5: another requester | 4 finds it; `409` |

## Notes

The content is checked and counted before anything is stored, so content over the limits costs no job.
