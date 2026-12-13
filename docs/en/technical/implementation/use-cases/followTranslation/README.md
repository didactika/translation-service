---
id: UC-005
name: followTranslation
title: Follow translations
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Follow translations — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranslation/README.md) | [Analysis](../../../analysis/use-cases/followTranslation/README.md) | [Design](../../../design/use-cases/followTranslation/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/followTranslation/README.md#tests) |

Design: [README](../../../design/use-cases/followTranslation/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.get`, `list` | controller | `src/modules/requests/translations.controller.ts:55`, `:68` | yes |
| `RequestsService.get` | service | `src/modules/requests/requests.service.ts:162` | yes |
| `RequestsService.list` | service | `src/modules/requests/requests.service.ts:173` | yes |
| `RequestsService.visible` | rule | `src/modules/requests/requests.service.ts:318` | yes |
| `RequestViews` | view | `src/modules/requests/request.views.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| lists by status and by reference, page by page, and shows each requester only its own | main flow, RN-008 | `tests/integration/translations.spec.ts:251` |
| writes and reads cursors and refuses foreign ones | A2 | `tests/unit/shared.spec.ts:57` |
