---
id: UC-007
name: cancelTranslation
title: Cancel a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancel a translation — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranslation/README.md) | [Analysis](../../../analysis/use-cases/cancelTranslation/README.md) | **Design** | [Implementation](../../../implementation/use-cases/cancelTranslation/README.md) | [Tests](../../../implementation/use-cases/cancelTranslation/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/cancelTranslation/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranslationsController.cancel` | HTTP route | `src/modules/requests/translations.controller.ts` |
| `RequestsService.cancel`, `cancelOrder` | service | `src/modules/requests/requests.service.ts` |
| `RequestLedger.cancel` | ledger | `src/modules/requests/request-ledger.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `DELETE /v1/translations/{uuid}` | uuid | `202` the request | `401`, `403`, `404` |
| `<namespace>.cancel_translation` | `uuid`, `fired_at`, `request.uuid` | `translation_canceled` | acknowledged without effect: off schema, repeated |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `translation.request` | update to `CANCELED`, content erased |
| `translation.target` | update open ones to `CANCELED` |
| `translation.block`, `result` | delete |
| `resilientmq.outbox_events` | insert `translation_canceled` |
