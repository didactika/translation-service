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
| `RequestsService.get`, `list`, `visible` | service | `src/modules/requests/requests.service.ts` |
| `RequestViews` | view | `src/modules/requests/request.views.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}` | uuid | `200` the request and its targets | `401`, `403`, `404` |
| `GET /v1/translations` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400`, `401`, `403` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request`, `target` | read |
