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
| `EngineClient` | client | `src/modules/engine/engine.client.ts` | yes |
| Routes of the engine | engine | `engine/translation_engine/server.py:56` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells its routes, its languages and the capacity of the engine | main flow | `tests/integration/translations.spec.ts:318` |
| the default engine translates between five languages with two opus mt models | RN-016 | `engine/tests/test_catalogue.py:14` |
| a many to many model translates between every pair of its languages | RN-016 | `engine/tests/test_catalogue.py:24` |
