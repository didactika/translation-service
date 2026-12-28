---
id: UC-005
name: followTranslation
title: Seguir las traducciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Seguir las traducciones — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranslation/README.md) | [Análisis](../../../analysis/use-cases/followTranslation/README.md) | [Diseño](../../../design/use-cases/followTranslation/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/followTranslation/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/followTranslation/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranslationsController.get` | controlador | `src/modules/requests/translations.controller.ts:77` | sí |
| `TranslationsController.list` | controlador | `src/modules/requests/translations.controller.ts:63` | sí |
| `RequestsService.get` | servicio | `src/modules/requests/requests.service.ts:162` | sí |
| `RequestsService.list` | servicio | `src/modules/requests/requests.service.ts:177` | sí |
| `RequestsService.visible` | servicio | `src/modules/requests/requests.service.ts:461` | sí |
| `TranslationListQuerySchema` | esquema | `src/modules/requests/request.schemas.ts:103` | sí |
| `RequestViews.translation` | vista | `src/modules/requests/request.views.ts:17` | sí |
| `RequestViews.target` (gives `review`) | vista | `src/modules/requests/request.views.ts:44` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| says what an open request waits for, and reads a list by cursor without counting it | S1, flujo principal | `tests/integration/request-lifecycle.spec.ts:118` |
| lists by status and by reference, page by page, and shows each requester only its own | S2, E3, RN-008, A1 | `tests/integration/translations.spec.ts:270` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S3, A2, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| refuses with 400 a page, a limit, a filter or a cursor outside the contract, and a cursor it did not write | S4, E4 | `tests/integration/api-edges.spec.ts:145` |
| keeps the HAL shape on every page, past the end and read by cursor | S5 | `tests/integration/api-edges.spec.ts:168` |
| writes and reads cursors and refuses foreign ones | S6, E4 | `tests/unit/shared.spec.ts:35` |
| refuses with 400 a query parameter the route does not take | S7, E2 | `tests/integration/api-edges.spec.ts:128` |
| answers every operation as the contract describes | S8 | `tests/contract/openapi.spec.ts:51` |
| gives an empty request.reference back unchanged, in the API and in every event | paso 3 | `tests/integration/api-edges.spec.ts:354` |
| responde 401 sin una credencial válida y 403 sin el permiso de la ruta | E1 | `tests/integration/api-edges.spec.ts:194`, `tests/integration/rate-limits.spec.ts:34` |
