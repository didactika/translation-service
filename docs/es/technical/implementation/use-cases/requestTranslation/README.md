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
| `TranslationsController.create` | controlador | `src/modules/requests/translations.controller.ts:36` | sí |
| `RequestsService.submit` | servicio | `src/modules/requests/requests.service.ts:59` | sí |
| `RequestsService.check` | validación | `src/modules/requests/requests.service.ts:251` | sí |
| `RequestsService.store` | servicio | `src/modules/requests/requests.service.ts:264` | sí |
| `TranslationBodySchema`, `ContentSchema` | esquema | `src/modules/requests/request.schemas.ts:27`, `:44` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | flujo principal | `tests/integration/translations.spec.ts:53` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | RN-001, A2, A3 | `tests/integration/translations.spec.ts:230` |
| refuses content over its limits and bodies that do not follow the schema | RN-002, A1 | `tests/integration/translations.spec.ts:240` |
| takes texts as strings or objects, and removes repeated target languages | flujo principal | `tests/unit/content.spec.ts:125` |
| refuses segments that end before they start, unknown formats and fields | A1 | `tests/unit/content.spec.ts:133` |
