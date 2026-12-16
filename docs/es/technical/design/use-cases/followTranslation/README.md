---
id: UC-005
name: followTranslation
title: Seguir las traducciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Seguir las traducciones — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranslation/README.md) | [Análisis](../../../analysis/use-cases/followTranslation/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/followTranslation/README.md) | [Pruebas](../../../implementation/use-cases/followTranslation/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/followTranslation/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranslationsController.get`, `list` | ruta HTTP | `src/modules/requests/translations.controller.ts` |
| `RequestsService.get`, `list`, `visible`, `view` | servicio | `src/modules/requests/requests.service.ts` |
| `TranslationListQuerySchema`, `TranslationListCursorSchema`, `PageQuerySchema` | esquema | `src/modules/requests/request.schemas.ts`, `src/shared/http/page-query.schema.ts` |
| `CursorUtils`, `HalPages` | paginación | `src/shared/utils/cursor.utils.ts`, `src/shared/http/hal-pages.ts` |
| `RequestViews.translation`, `target` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}` | uuid | `200` la solicitud: `status`, `waiting_for`, idiomas, recuentos, `targets` (`language`, `status`, `blocks`, `copied`, `untranslated`, `review`, `routes`, `failure`, `finished_at`), `failure`, `history`, tiempos | `400`, `401`, `403`, `404 not_found`, `429` |
| `GET /v1/translations` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400 invalid_request`, `401`, `403`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request`, `translation.target` | lee |
