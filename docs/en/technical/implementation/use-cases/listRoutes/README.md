---
id: UC-008
name: listRoutes
title: List the routes and languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 List the routes and languages — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listRoutes/README.md) | [Analysis](../../../analysis/use-cases/listRoutes/README.md) | [Design](../../../design/use-cases/listRoutes/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/listRoutes/README.md#tests) |

Design: [README](../../../design/use-cases/listRoutes/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `EngineInfoController.routes` | controller | `src/modules/requests/engine-info.controller.ts:20` | yes |
| `EngineInfoController.languages` | controller | `src/modules/requests/engine-info.controller.ts:33` | yes |
| `EngineClient.routes` | client | `src/modules/engine/engine.client.ts:150` | yes |
| Routes of the engine (`do_GET`) | engine | `engine/translation_engine/server.py:42` | yes |
| `Catalogue.route`, `languages` | engine | `engine/translation_engine/catalogue.py:154`, `engine/translation_engine/catalogue.py:163` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine, and runs twice as many blocks as slots | S1, main flow, A1 | `tests/integration/translations.spec.ts:318` |
| a routes file mixes models and the best score wins | S2, RN-016 | `engine/tests/test_catalogue.py:42` |
