---
id: UC-008
name: listRoutes
title: Consultar las rutas y los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Consultar las rutas y los idiomas — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listRoutes/README.md) | [Análisis](../../../analysis/use-cases/listRoutes/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/listRoutes/README.md) | [Pruebas](../../../implementation/use-cases/listRoutes/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/listRoutes/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `EngineInfoController.routes`, `languages` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.routes` | cliente | `src/modules/engine/engine.client.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/routes` |  | `200` `items`: origen, destino, modelo, puntuación | `401`, `403`, `503 engine_unavailable` |
| `GET /v1/languages` |  | `200` `items`: idioma y sus destinos | `401`, `403`, `503 engine_unavailable` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.webservice_log` | inserta la llamada al motor |
