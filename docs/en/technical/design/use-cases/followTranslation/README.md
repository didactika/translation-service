---
id: UC-005
name: followTranslation
title: Follow translations
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Follow translations — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranslation/README.md) | [Analysis](../../../analysis/use-cases/followTranslation/README.md) | **Design** | [Implementation](../../../implementation/use-cases/followTranslation/README.md) | [Tests](../../../implementation/use-cases/followTranslation/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/followTranslation/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.get`, `list` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `RequestsService.get`, `list`, `visible`, `view` | service | `src/modules/requests/requests.service.ts` |
| `TranslationListQuerySchema`, `TranslationListCursorSchema`, `PageQuerySchema` | schema | `src/modules/requests/request.schemas.ts`, `src/shared/http/page-query.schema.ts` |
| `CursorUtils`, `HalPages` | pagination | `src/shared/utils/cursor.utils.ts`, `src/shared/http/hal-pages.ts` |
| `RequestViews.translation`, `target` | view | `src/modules/requests/request.views.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}` | uuid | `200` the request: `status`, `waiting_for`, languages, counts, `targets` (`language`, `status`, `blocks`, `copied`, `untranslated`, `review`, `routes`, `failure`, `finished_at`), `failure`, `history`, times | `400`, `401`, `403`, `404 not_found`, `429` |
| `GET /v1/translations` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400 invalid_request`, `401`, `403`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request`, `translation.target` | read |
