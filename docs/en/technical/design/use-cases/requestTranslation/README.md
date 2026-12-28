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
| `AuthGuard`, `RequestLimiter`, `@RequireScope("translations:write")` | security | `src/modules/auth/auth.guard.ts`, `request-limiter.ts` |
| `TranslationBodySchema`, `ContentSchema`, `NoQuerySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.submit`, `check`, `store`, `insert`, `repeated` | service | `src/modules/requests/requests.service.ts` |
| `ContentUnitsBuilder.of` | domain | `src/modules/content/content-units.ts` |
| `QueuePriority.of` | queue order | `src/modules/requests/queue-priority.ts` |
| `AuditService.record` | audit | `src/modules/audit/audit.service.ts` |
| `RequestViews.translation` | view | `src/modules/requests/request.views.ts` |

## Sequence

### Checking the request

![Checking the request](./sequence.svg)

### Storing it

![Storing it](./sequence-store.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/translations` | `request` (`uuid`, `reference`, `priority`), `source_language`, `target_languages`, `content` (`texts`, `segments` or `document` with `format`) | `201` new or `200` repeated, with the request and its targets | `400 invalid_request`, `401`, `403`, `409 request_uuid_taken`, `413`, `415`, `422 content_invalid`, `422 content_too_large`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | insert `QUEUED` with its content (`ON CONFLICT DO NOTHING`), or read |
| `translation.target` | insert one `PENDING` per language |
| `operations.process_queue` | insert `TRANSLATION_PLAN` |
| `operations.audit_log` | insert `request_translation` |
