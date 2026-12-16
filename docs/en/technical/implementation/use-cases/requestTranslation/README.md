---
id: UC-002
name: requestTranslation
title: Ask for a translation
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Ask for a translation — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranslation/README.md) | [Analysis](../../../analysis/use-cases/requestTranslation/README.md) | [Design](../../../design/use-cases/requestTranslation/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/requestTranslation/README.md#tests) |

Design: [README](../../../design/use-cases/requestTranslation/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranslationsController.create` | controller | `src/modules/requests/translations.controller.ts:41` | yes |
| `RequestsService.submit` | service | `src/modules/requests/requests.service.ts:63` | yes |
| `RequestsService.check` | validation | `src/modules/requests/requests.service.ts:270` | yes |
| `RequestsService.store` | service | `src/modules/requests/requests.service.ts:308` | yes |
| `TranslationBodySchema`, `ContentSchema` | schema | `src/modules/requests/request.schemas.ts:65`, `:62` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | main flow | `tests/integration/translations.spec.ts:55` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | RN-001, A2, A3 | `tests/integration/translations.spec.ts:237` |
| refuses content over its limits and bodies that do not follow the schema | RN-002, A1 | `tests/integration/translations.spec.ts:247` |
| takes texts as strings or objects, and removes repeated target languages | main flow | `tests/unit/content.spec.ts:155` |
| refuses segments that end before they start, unknown formats and fields | A1 | `tests/unit/content.spec.ts:163` |
