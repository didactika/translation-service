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
| `RequestsService.get`, `list`, `visible` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestViews` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}` | uuid | `200` la solicitud y sus destinos | `401`, `403`, `404` |
| `GET /v1/translations` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400`, `401`, `403` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request`, `target` | lee |
