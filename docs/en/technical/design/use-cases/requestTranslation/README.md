---
id: UC-002
name: requestTranslation
title: Ask for a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Ask for a translation — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranslation/README.md) | [Analysis](../../../analysis/use-cases/requestTranslation/README.md) | **Design** | [Implementation](../../../implementation/use-cases/requestTranslation/README.md) | [Tests](../../../implementation/use-cases/requestTranslation/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/requestTranslation/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.create` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `RequestsService.submit`, `check`, `store` | service | `src/modules/requests/requests.service.ts` |
| `TranslationBodySchema`, `ContentSchema` | schema | `src/modules/requests/request.schemas.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/translations` | `request` (`uuid`, `reference`, `priority`), `source_language`, `target_languages`, `content` | `201` new or `200` repeated, with the request | `400`, `401`, `403`, `409 request_uuid_taken`, `422 content_too_large` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | insert or read |
| `translation.target` | insert one per language |
| `operations.process_queue` | insert `TRANSLATION_PLAN` |
| `operations.audit_log` | insert |
