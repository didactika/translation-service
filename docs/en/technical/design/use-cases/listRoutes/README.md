---
id: UC-008
name: listRoutes
title: List the routes and languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 List the routes and languages — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listRoutes/README.md) | [Analysis](../../../analysis/use-cases/listRoutes/README.md) | **Design** | [Implementation](../../../implementation/use-cases/listRoutes/README.md) | [Tests](../../../implementation/use-cases/listRoutes/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/listRoutes/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `EngineInfoController.routes`, `languages`, `read` | HTTP route | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.routes` | client | `src/modules/engine/engine.client.ts` |
| `GET /engine/v1/routes`, `Catalogue.route`, `languages` | engine | `engine/translation_engine/server.py`, `catalogue.py` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/routes` |  | `200` `items`, each with `source`, `target`, `model` and `score` | `400`, `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /v1/languages` |  | `200` `items`, each with `language` and its `targets`, in alphabetical order | `400`, `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /engine/v1/routes` |  | `routes`, `languages` | `401` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| none | the call to the engine for its routes is not logged |
