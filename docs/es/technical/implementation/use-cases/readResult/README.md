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
| `TranslationsController.result` | controlador | `src/modules/requests/translations.controller.ts:83` | sí |
| `RequestsService.result` | servicio | `src/modules/requests/requests.service.ts:204` | sí |
| `TimedTextFormats` | formatos | `src/modules/assembly/timed-text-formats.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| gives segments as WebVTT, SubRip and text | flujo principal | `tests/integration/translations.spec.ts:89` |
| answers 409 for a result not ready yet, 404 for a language not asked for and 410 for one past its retention | A1, A2, A3, RN-009 | `tests/integration/translations.spec.ts:269` |
