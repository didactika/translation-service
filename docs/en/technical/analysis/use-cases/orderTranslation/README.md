---
id: UC-003
name: orderTranslation
title: Order a translation on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Order a translation on the bus — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranslation/README.md) | **Analysis** | [Design](../../../design/use-cases/orderTranslation/README.md) | [Implementation](../../../implementation/use-cases/orderTranslation/README.md) | [Tests](../../../implementation/use-cases/orderTranslation/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/orderTranslation/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Order consumer | boundary | Takes the orders from the queue of the service. |
| Message guard | control | Checks the signature. |
| Request intake | control | Stores the request once. |
| Event outbox | control | Saves every event in the transaction of its change. |
| Event relay | boundary | Sends the saved events to the bus. |
| Request, Message | entity | The request and the messages kept by the messaging library. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The order is acknowledged once its effect is saved; the events are sent later by another process, so a broken bus delays them but never loses them.
