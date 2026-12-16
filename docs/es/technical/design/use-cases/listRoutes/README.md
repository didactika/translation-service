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
| `EngineInfoController.routes`, `languages`, `read` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.routes` | cliente | `src/modules/engine/engine.client.ts` |
| `GET /engine/v1/routes`, `Catalogue.route`, `languages` | motor | `engine/translation_engine/server.py`, `catalogue.py` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/routes` |  | `200` `items`, cada uno con `source`, `target`, `model` y `score` | `400`, `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /v1/languages` |  | `200` `items`, cada uno con `language` y sus `targets`, en orden alfabético | `400`, `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /engine/v1/routes` |  | `routes`, `languages` | `401` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| ninguna | la llamada al motor para pedir sus rutas no se registra |
