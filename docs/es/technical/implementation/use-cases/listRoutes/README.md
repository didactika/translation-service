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
| `EngineClient.routes` | cliente | `src/modules/engine/engine.client.ts:151` | sí |
| Rutas del motor (`do_GET`) | motor | `engine/translation_engine/server.py:42` | sí |
| `Catalogue.route`, `languages` | motor | `engine/translation_engine/catalogue.py:154`, `engine/translation_engine/catalogue.py:163` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine, and runs twice as many blocks as slots | S1, flujo principal, A1 | `tests/integration/translations.spec.ts:330` |
| a routes file mixes models and the best score wins | S2, RN-016 | `engine/tests/test_catalogue.py:42` |
| responde 401 sin una credencial válida y 403 sin el permiso de la ruta | E1 | `tests/integration/api-edges.spec.ts:194`, `tests/integration/rate-limits.spec.ts:34` |
| Sin prueba automática de las listas con el motor ausente | E2 | — |
