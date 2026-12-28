---
id: REQ
status: draft
origin: code
sourceOfTruth: code
---

# Requirements

## Index

- [Actors](./actors.md)
- [Requirements catalogue](./requirements.md)

## Use cases

<!-- use-cases:start -->

11 use cases, 3 actors.

| ID | Use case | Actor | Package | Requirement | Analysis | Design | Implementation | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Translate short texts at once](./use-cases/translateNow/README.md) | [Requester](./context-requester.svg) | Immediate | RF-001 | [card](../analysis/use-cases/translateNow/README.md) | [card](../design/use-cases/translateNow/README.md) | [card](../implementation/use-cases/translateNow/README.md) | draft |
| UC-002 | [Ask for a translation](./use-cases/requestTranslation/README.md) | [Requester](./context-requester.svg) | Requests | RF-002 | [card](../analysis/use-cases/requestTranslation/README.md) | [card](../design/use-cases/requestTranslation/README.md) | [card](../implementation/use-cases/requestTranslation/README.md) | draft |
| UC-003 | [Order a translation on the bus](./use-cases/orderTranslation/README.md) | [Ordering service](./context-ordering-service.svg) | Messaging | RF-007, RF-008, RF-014 | [card](../analysis/use-cases/orderTranslation/README.md) | [card](../design/use-cases/orderTranslation/README.md) | [card](../implementation/use-cases/orderTranslation/README.md) | draft |
| UC-004 | [Translate content](./use-cases/translateContent/README.md) | [Requester](./context-requester.svg), [Ordering service](./context-ordering-service.svg) | Translation | RF-003, RF-004, RF-014 | [card](../analysis/use-cases/translateContent/README.md) | [card](../design/use-cases/translateContent/README.md) | [card](../implementation/use-cases/translateContent/README.md) | draft |
| UC-005 | [Follow translations](./use-cases/followTranslation/README.md) | [Requester](./context-requester.svg) | Requests | RF-005, RF-014 | [card](../analysis/use-cases/followTranslation/README.md) | [card](../design/use-cases/followTranslation/README.md) | [card](../implementation/use-cases/followTranslation/README.md) | draft |
| UC-006 | [Read a translated result](./use-cases/readResult/README.md) | [Requester](./context-requester.svg) | Requests | RF-006, RF-014 | [card](../analysis/use-cases/readResult/README.md) | [card](../design/use-cases/readResult/README.md) | [card](../implementation/use-cases/readResult/README.md) | draft |
| UC-007 | [Cancel a translation](./use-cases/cancelTranslation/README.md) | [Requester](./context-requester.svg), [Ordering service](./context-ordering-service.svg) | Requests | RF-009, RF-007 | [card](../analysis/use-cases/cancelTranslation/README.md) | [card](../design/use-cases/cancelTranslation/README.md) | [card](../implementation/use-cases/cancelTranslation/README.md) | draft |
| UC-008 | [List the routes and languages](./use-cases/listRoutes/README.md) | [Requester](./context-requester.svg) | Catalogue | RF-010 | [card](../analysis/use-cases/listRoutes/README.md) | [card](../design/use-cases/listRoutes/README.md) | [card](../implementation/use-cases/listRoutes/README.md) | draft |
| UC-009 | [Operate the service](./use-cases/operateService/README.md) | [Operator](./context-operator.svg) | Operations | RF-011, RF-012, RF-014 | [card](../analysis/use-cases/operateService/README.md) | [card](../design/use-cases/operateService/README.md) | [card](../implementation/use-cases/operateService/README.md) | draft |
| UC-010 | [Create keys](./use-cases/createKeys/README.md) | [Operator](./context-operator.svg) | Operations | RF-013 | [card](../analysis/use-cases/createKeys/README.md) | [card](../design/use-cases/createKeys/README.md) | [card](../implementation/use-cases/createKeys/README.md) | draft |
| UC-011 | [Read the contracts](./use-cases/readContracts/README.md) | [Requester](./context-requester.svg) | Catalogue | RF-015 | [card](../analysis/use-cases/readContracts/README.md) | [card](../design/use-cases/readContracts/README.md) | [card](../implementation/use-cases/readContracts/README.md) | draft |

### Use-case diagram

![Use cases](./use-case-overview.svg)

### By actor

#### Operator

![Operator](./use-cases-operator.svg)

#### Ordering service

![Ordering service](./use-cases-orderingservice.svg)

#### Requester

![Requester](./use-cases-requester.svg)

<!-- use-cases:end -->

The index and its diagrams are generated from the use-case cards by the `index` command. Edit the cards (front matter: `actor`, `package`, `includes`, `extends`), not this block.

## Conventions

- `specification.puml` is the behavioural source of truth of a use case: a statechart with the Actor/System conversation.
- The interface of the service is its HTTP API and the message bus, so the use cases have no wireframes.
- Each use-case folder holds `README.md` and `specification.puml`.
