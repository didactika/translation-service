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
| `TranslationsController.get`, `list` | controlador | `src/modules/requests/translations.controller.ts:77`, `:63` | sí |
| `RequestsService.get` | servicio | `src/modules/requests/requests.service.ts:162` | sí |
| `RequestsService.list` | servicio | `src/modules/requests/requests.service.ts:177` | sí |
| `RequestsService.visible` | regla | `src/modules/requests/requests.service.ts:461` | sí |
| `RequestViews` | vista | `src/modules/requests/request.views.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| lists by status and by reference, page by page, and shows each requester only its own | flujo principal, RN-008 | `tests/integration/translations.spec.ts:258` |
| writes and reads cursors and refuses foreign ones | A2 | `tests/unit/shared.spec.ts:35` |
