---
id: IMP
status: draft
origin: code
sourceOfTruth: code
---

# Implementation

This folder links the model to the code. The [code map](./code-map.md) lists each model element and where it lives; each use case has a card with its code and its tests. Paths start at the root of the repository: `src/` for the control plane, `engine/` for the translation engine, `tests/` and `engine/tests/` for the tests.

| ID | Use case | Card |
| --- | --- | --- |
| UC-001 | Translate short texts at once | [implementation](./use-cases/translateNow/README.md) |
| UC-002 | Ask for a translation | [implementation](./use-cases/requestTranslation/README.md) |
| UC-003 | Order a translation on the bus | [implementation](./use-cases/orderTranslation/README.md) |
| UC-004 | Translate content | [implementation](./use-cases/translateContent/README.md) |
| UC-005 | Follow translations | [implementation](./use-cases/followTranslation/README.md) |
| UC-006 | Read a translated result | [implementation](./use-cases/readResult/README.md) |
| UC-007 | Cancel a translation | [implementation](./use-cases/cancelTranslation/README.md) |
| UC-008 | List the routes and languages | [implementation](./use-cases/listRoutes/README.md) |
| UC-009 | Operate the service | [implementation](./use-cases/operateService/README.md) |
| UC-010 | Create keys | [implementation](./use-cases/createKeys/README.md) |
| UC-011 | Read the contracts | [implementation](./use-cases/readContracts/README.md) |
