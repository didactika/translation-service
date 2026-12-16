---
id: UC-002
name: requestTranslation
title: Pedir una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una traducción — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranslation/README.md) | [Análisis](../../../analysis/use-cases/requestTranslation/README.md) | [Diseño](../../../design/use-cases/requestTranslation/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/requestTranslation/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/requestTranslation/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranslationsController.create` | controlador | `src/modules/requests/translations.controller.ts:41` | sí |
| `AuthGuard.canActivate` | seguridad | `src/modules/auth/auth.guard.ts:44` | sí |
| `TranslationBodySchema` | esquema | `src/modules/requests/request.schemas.ts:65` | sí |
| `RequestsService.submit` | servicio | `src/modules/requests/requests.service.ts:63` | sí |
| `RequestsService.check` | servicio | `src/modules/requests/requests.service.ts:270` | sí |
| `RequestsService.store` | servicio | `src/modules/requests/requests.service.ts:308` | sí |
| `RequestsService.repeated` | servicio | `src/modules/requests/requests.service.ts:354` | sí |
| `RequestsService.insert` | servicio | `src/modules/requests/requests.service.ts:377` | sí |
| `ContentUnitsBuilder.of` | dominio | `src/modules/content/content-units.ts:17` | sí |
| `QueuePriority.of` | orden de la cola | `src/modules/requests/queue-priority.ts:23` | sí |
| `AuditService.record` | auditoría | `src/modules/audit/audit.service.ts:32` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | S1, flujo principal | `tests/integration/translations.spec.ts:55` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | S2, A1, E5, RN-001 | `tests/integration/translations.spec.ts:237` |
| creates one request when the same request.uuid is asked for at once, and refuses it to a second requester racing the first | S3, A2 | `tests/integration/api-edges.spec.ts:276` |
| refuses content over its limits and bodies that do not follow the schema | S4, E2, E4, RN-002 | `tests/integration/translations.spec.ts:247` |
| refuses with 400 every body that does not follow the schema, and stores nothing | S4, E2 | `tests/integration/api-edges.spec.ts:60` |
| takes a body only as JSON: 415 for any other content type, 400 for broken JSON and 413 above the limit | S5, E2 | `tests/integration/api-edges.spec.ts:111` |
| refuses content it cannot store with 422 content_invalid, never 500, and stores nothing | S6, E3 | `tests/integration/request-lifecycle.spec.ts:50` |
| keeps text in any script, and refuses with 422 what the database cannot store | S6, E3 | `tests/integration/api-edges.spec.ts:367` |
| answers 401 without a valid credential and 403 without the scope of the route | S7, E1 | `tests/integration/api-edges.spec.ts:194` |
| refuses a request.uuid another requester used, and the cancellation of a request of another, even to one that may read every request | S8, E5 | `tests/integration/api-edges.spec.ts:252` |
| takes texts as strings or objects, and removes repeated target languages | S9, paso 2 | `tests/unit/content.spec.ts:155` |
| refuses segments that end before they start, unknown formats and fields | E2 | `tests/unit/content.spec.ts:163` |
| puts every request asked for through the API before every order of the bus, and orders each group by priority | S10, paso 5 | `tests/unit/queue-priority.spec.ts:5` |
