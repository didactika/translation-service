---
id: UC-008
name: listRoutes
title: Consultar las rutas y los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Consultar las rutas y los idiomas — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listRoutes/README.md) | [Análisis](../../../analysis/use-cases/listRoutes/README.md) | [Diseño](../../../design/use-cases/listRoutes/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/listRoutes/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/listRoutes/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `EngineInfoController.routes` | controlador | `src/modules/requests/engine-info.controller.ts:20` | sí |
| `EngineInfoController.languages` | controlador | `src/modules/requests/engine-info.controller.ts:33` | sí |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` | sí |
| Routes of the engine | motor | `engine/translation_engine/server.py:56` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine | flujo principal | `tests/integration/translations.spec.ts:303` |
| the default engine translates between five languages with two opus mt models | RN-016 | `engine/tests/test_catalogue.py:14` |
| a many to many model translates between every pair of its languages | RN-016 | `engine/tests/test_catalogue.py:24` |
