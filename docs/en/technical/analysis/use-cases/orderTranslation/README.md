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
| Ordering service | actor | Sends `translate_content`, receives the events. |
| Order consumer | boundary | Takes the orders from the queue of the service and records them for the worker. |
| Message guard | control | Checks the signature. |
| Worker | boundary | Claims the recorded orders and applies them in batches. |
| RequestController | control | Applies each order in its own savepoint; stores each request once, or a failed one with its event. |
| Request ledger | control | Changes the status of requests and languages and saves their events. |
| Event outbox | control | Saves every event in the transaction of its change. |
| Event relay | boundary | Sends the saved events to the bus. |
| Request, Job, Message | entity | The request, the jobs of the orders, the orders and events. |

## Collaboration

### Recording and applying the orders

![Recording and applying the orders](./collaboration.svg)

### The events

![The events](./collaboration-events.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 7, then the events 1 to 4 |
| A1: delivered again | 2 finds the message id |
| A2: `request.uuid` known | 7 creates nothing |
| A3, A4, A6: parts, review, nobody listens | events 4 |
| A5: canceled | events 1 |
| E1, E2: signature, schema | 3 or 4 acknowledges and stops |
| E3, E5: content not acceptable | 7 stores it failed |
| E4: not recorded | 4 fails |
| E6, E7: an order fails | 6 rolls it back alone; out of attempts it fails |

## Notes

The order is acknowledged as soon as it is recorded for the worker. The events are sent later by another process, so a broken bus delays them but never loses them, and an event never announces a change that was rolled back.
