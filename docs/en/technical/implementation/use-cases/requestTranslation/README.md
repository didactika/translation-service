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
| `AuthGuard.canActivate` | security | `src/modules/auth/auth.guard.ts:44` | yes |
| `TranslationBodySchema` | schema | `src/modules/requests/request.schemas.ts:65` | yes |
| `RequestsService.submit` | service | `src/modules/requests/requests.service.ts:63` | yes |
| `RequestsService.check` | service | `src/modules/requests/requests.service.ts:270` | yes |
| `RequestsService.store` | service | `src/modules/requests/requests.service.ts:308` | yes |
| `RequestsService.repeated` | service | `src/modules/requests/requests.service.ts:354` | yes |
| `RequestsService.insert` | service | `src/modules/requests/requests.service.ts:377` | yes |
| `ContentUnitsBuilder.of` | domain | `src/modules/content/content-units.ts:17` | yes |
| `QueuePriority.of` | queue order | `src/modules/requests/queue-priority.ts:23` | yes |
| `AuditService.record` | audit | `src/modules/audit/audit.service.ts:32` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | S1, main flow | `tests/integration/translations.spec.ts:55` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | S2, A1, E5, RN-001 | `tests/integration/translations.spec.ts:237` |
| creates one request when the same request.uuid is asked for at once, and refuses it to a second requester racing the first | S3, A2 | `tests/integration/api-edges.spec.ts:276` |
| refuses content over its limits and bodies that do not follow the schema | S4, E2, E4, RN-002 | `tests/integration/translations.spec.ts:247` |
| refuses with 400 every body that does not follow the schema, and stores nothing | S4, E2 | `tests/integration/api-edges.spec.ts:60` |
| takes a body only as JSON: 415 for any other content type, 400 for broken JSON and 413 above the limit | S5, E2 | `tests/integration/api-edges.spec.ts:111` |
| refuses content it cannot store with 422 content_invalid, never 500, and stores nothing | S6, E3 | `tests/integration/request-lifecycle.spec.ts:50` |
| keeps text in any script, and refuses with 422 what the database cannot store | S6, E3 | `tests/integration/api-edges.spec.ts:367` |
| answers 401 without a valid credential and 403 without the scope of the route | S7, E1 | `tests/integration/api-edges.spec.ts:194` |
| refuses a request.uuid another requester used, and the cancellation of a request of another, even to one that may read every request | S8, E5 | `tests/integration/api-edges.spec.ts:252` |
| takes texts as strings or objects, and removes repeated target languages | S9, step 2 | `tests/unit/content.spec.ts:155` |
| refuses segments that end before they start, unknown formats and fields | E2 | `tests/unit/content.spec.ts:163` |
| puts every request asked for through the API before every order of the bus, and orders each group by priority | S10, step 5 | `tests/unit/queue-priority.spec.ts:5` |
