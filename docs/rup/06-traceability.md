# Traceability

| Requirement | Code | Tests |
|---|---|---|
| UC-1 Short texts at once | `requests/immediate-translation.service.ts` | `integration/translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-2 Ask for a translation | `requests/requests.service.ts`, `request.schemas.ts` | `translations.spec.ts`, `unit/content.spec.ts` |
| UC-3 Translate | `translation/*.runner.ts`, `content/*` | `translations.spec.ts`, `content.spec.ts`, `engine/tests` |
| UC-4 Follow and read | `requests.service.ts`, `request.views.ts`, `subtitle-formats.ts` | `translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-5 Cancel | `request-ledger.ts` | `translations.spec.ts`, `integration/orders.spec.ts` |
| UC-6 Orders and events | `orders`, `events`, `content-parts.ts` | `orders.spec.ts`, `publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-7 Operate | `operations`, `engine-info.controller.ts`, `service.worker.ts`, `retention.runner.ts` | `worker.spec.ts` |
| BR-1 Immediate limits | `immediate-translation.service.ts` | `translations.spec.ts` |
| BR-2 Idempotence | `requests.service.ts` | `translations.spec.ts`, `orders.spec.ts` |
| BR-3 Limits | `requests.service.ts` (`check`) | `translations.spec.ts`, `orders.spec.ts` |
| BR-4 Source languages | `plan.runner.ts`, `assembly.runner.ts`, `block-planner.ts` | `translations.spec.ts`, `content.spec.ts` |
| BR-5 Pair without route | `plan.runner.ts`, `request-ledger.ts` | `translations.spec.ts` |
| BR-6 Times and formats | `content-units.ts`, `document-codec.ts` | `content.spec.ts`, `translations.spec.ts` |
| BR-7 Busy and failing engine | `engine-outcomes.ts`, `base.worker.ts` | `translations.spec.ts`, `content.spec.ts` |
| BR-8 Closing a request | `request-ledger.ts` (`closeIfDone`) | `translations.spec.ts`, `worker.spec.ts` |
| BR-9 Own requests only | `requests.service.ts` | `translations.spec.ts` |
| BR-10 Orders in any order | `requests.service.ts` (`cancelOrder`) | `orders.spec.ts` |
| BR-11 Parts | `content-parts.ts`, `assembly.runner.ts` | `translations.spec.ts`, `content.spec.ts` |
| BR-12 Events with their change | `event-outbox.ts` | `publisher.spec.ts` |
| BR-13 Failed jobs | `service.worker.ts` | `worker.spec.ts` |
