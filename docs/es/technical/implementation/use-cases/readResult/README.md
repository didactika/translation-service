---
id: UC-006
name: readResult
title: Leer un resultado traducido
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Leer un resultado traducido — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | [Análisis](../../../analysis/use-cases/readResult/README.md) | [Diseño](../../../design/use-cases/readResult/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/readResult/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranslationsController.result` | controlador | `src/modules/requests/translations.controller.ts:94` | sí |
| `ResultQuerySchema` | esquema | `src/modules/requests/request.schemas.ts:118` | sí |
| `RequestsService.result` | servicio | `src/modules/requests/requests.service.ts:218` | sí |
| `RequestsService.liveResult` | servicio | `src/modules/requests/requests.service.ts:452` | sí |
| `RequestViews.result` (gives `review`) | vista | `src/modules/requests/request.views.ts:67` | sí |
| `TimedTextFormats` | formatos | `src/modules/assembly/timed-text-formats.ts:7` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | S1, flujo principal | `tests/integration/translations.spec.ts:55` |
| gives segments as WebVTT, SubRip and text | S2, A1 | `tests/integration/translations.spec.ts:91` |
| translates a Markdown document and keeps its format | S3, A2 | `tests/integration/translations.spec.ts:150` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S4, A4, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| answers 409 for a result not ready yet, 404 for a language not asked for and 410 for one past its retention | S5, E3, E6, E7, RN-009 | `tests/integration/translations.spec.ts:296` |
| answers 410 for a result past its expiry at once, before the retention job deletes it | S6, E7 | `tests/integration/api-edges.spec.ts:342` |
| responde 401 sin una credencial válida y 403 sin el permiso de la ruta | E1 | `tests/integration/api-edges.spec.ts:194` |
| rechaza con 400 un parámetro de consulta que la ruta no admite | E2 | `tests/integration/api-edges.spec.ts:128` |
| cancela una solicitud, borra lo que queda y omite los bloques sin empezar: su resultado responde `410` | E4 | `tests/integration/translations.spec.ts:230` |
| falla la solicitud cuando no se puede traducir ningún idioma: su resultado responde `410` | E5 | `tests/integration/translations.spec.ts:138` |
| Sin prueba automática de los textos sueltos como texto, de `read_all` sobre el resultado ni de un formato que no encaja | A3, A5, E8 | — |
