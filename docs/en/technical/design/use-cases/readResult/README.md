---
id: UC-006
name: readResult
title: Read a translated result
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Read a translated result — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | [Analysis](../../../analysis/use-cases/readResult/README.md) | **Design** | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/readResult/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.result` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `RequestsService.result` | service | `src/modules/requests/requests.service.ts` |
| `SubtitleFormats` | formats | `src/modules/assembly/subtitle-formats.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `format` (`json`, `vtt`, `srt`, `text`, `document`) | `200` the content | `404`, `409 result_not_ready`, `410 result_expired`, `422 format_unsupported` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.target`, `result` | read |
