---
id: ACT
status: draft
origin: code
sourceOfTruth: code
---

# Actors

| Actor | Type | Goal | Related use cases |
| --- | --- | --- | --- |
| Requester | Primary | Get content translated over HTTP: at once for short texts, or by a request to follow, read and cancel; read the routes and the contracts of the deployment. An application or a person with a service key or a token, with the scopes `translations:write` and `translations:read` (`translations:read_all` to see every request). | [UC-001](./use-cases/translateNow/README.md), [UC-002](./use-cases/requestTranslation/README.md), [UC-005](./use-cases/followTranslation/README.md), [UC-006](./use-cases/readResult/README.md), [UC-007](./use-cases/cancelTranslation/README.md), [UC-008](./use-cases/listRoutes/README.md), [UC-011](./use-cases/readContracts/README.md) |
| Ordering service | Primary | Get content translated through the message bus: send `translate_content` or `cancel_translation` and listen to the events. | [UC-003](./use-cases/orderTranslation/README.md), [UC-007](./use-cases/cancelTranslation/README.md) |
| Operator | Primary | Run the service: create keys, choose the models and routes, watch the health, the queue and the engine. Holds `operations:read` and runs the images. | [UC-009](./use-cases/operateService/README.md), [UC-010](./use-cases/createKeys/README.md) |
