---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Analysis

## Analysis classes

![Analysis classes](./class-diagram.svg)

Stereotypes: `<<boundary>>` interface, `<<control>>` coordination, `<<entity>>` domain information.

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Translations API, Translate API, Routes API, Operations API | boundary | The HTTP routes through which requesters and operators work. |
| Order consumer, Event relay | boundary | Take the orders from the bus and send the events to it. |
| Worker | boundary | Takes the jobs of the queue and hands each to its runner. |
| Translation engine | boundary | The separate process that runs the models. |
| keys command | boundary | Creates keys and prints them. |
| Request intake | control | Validates a request, checks its limits, applies idempotence and stores it with its targets and its plan. |
| Immediate translator | control | Translates short texts in one call to the engine, without storing them. |
| Request reader | control | Shows a request, a page of requests or a result, to whoever may see it. |
| Request ledger | control | The only place that changes the status of a request or a language, with its history and its event. |
| Message guard | control | Checks the signatures of the orders. |
| Plan runner, Block runner, Assembly runner | control | Carry each language of a request from its plan to its result. |
| Event outbox | control | Saves each event in the transaction of its change. |
| Operations reader, Retention runner | control | Compute the figures of the service and delete what passed its retention. |
| Request, Target, Block, Result, Job, Message | entity | The stored information. |

## Use-case realizations

| ID | Use case | Collaboration |
| --- | --- | --- |
| UC-001 | [Translate short texts at once](./use-cases/translateNow/README.md) | [collaboration](./use-cases/translateNow/collaboration.svg) |
| UC-002 | [Ask for a translation](./use-cases/requestTranslation/README.md) | [collaboration](./use-cases/requestTranslation/collaboration.svg) |
| UC-003 | [Order a translation on the bus](./use-cases/orderTranslation/README.md) | [collaboration](./use-cases/orderTranslation/collaboration.svg) |
| UC-004 | [Translate content](./use-cases/translateContent/README.md) | [collaboration](./use-cases/translateContent/collaboration.svg) |
| UC-005 | [Follow translations](./use-cases/followTranslation/README.md) | [collaboration](./use-cases/followTranslation/collaboration.svg) |
| UC-006 | [Read a translated result](./use-cases/readResult/README.md) | [collaboration](./use-cases/readResult/collaboration.svg) |
| UC-007 | [Cancel a translation](./use-cases/cancelTranslation/README.md) | [collaboration](./use-cases/cancelTranslation/collaboration.svg) |
| UC-008 | [List the routes and languages](./use-cases/listRoutes/README.md) | [collaboration](./use-cases/listRoutes/collaboration.svg) |
| UC-009 | [Operate the service](./use-cases/operateService/README.md) | [collaboration](./use-cases/operateService/collaboration.svg) |
| UC-010 | [Create keys](./use-cases/createKeys/README.md) | [collaboration](./use-cases/createKeys/collaboration.svg) |
