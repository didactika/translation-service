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
| `ResultQuerySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.result`, `liveResult`, `visible` | service | `src/modules/requests/requests.service.ts` |
| `RequestViews.result` | view | `src/modules/requests/request.views.ts` |
| `TimedTextFormats` | formats | `src/modules/assembly/timed-text-formats.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `format` (`json`, `vtt`, `srt`, `text`) | `200` the content; in JSON `request`, `target` (`language`, `routes`, `copied`, `untranslated`, `review`, `item_count`, `sha256`, `bytes`, `content`), `metrics`, `expires_at` | `400`, `401`, `403`, `404 not_found`, `409 result_not_ready`, `410 result_canceled`, `410 result_failed`, `410 result_expired`, `422 format_unsupported`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request`, `translation.target` | read, `review` included |
| `translation.result` | read, with `expires_at > now()` by the clock of the database |
