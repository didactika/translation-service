---
title: Traceability
summary: Where each use case, business rule and behaviour of the engine lives in the code, and which tests cover it.
order: 10
---

# Traceability

This document points each requirement to the code that carries it out and the tests that cover it. The use cases and rules are those of [Use cases](../requirements/use-cases.md).

Paths are given from `src/modules/` for the control plane and from `tests/` for its tests. The engine and its tests are under `engine/`.

## Use cases

| Requirement | Code | Tests |
|---|---|---|
| UC-1 Short texts at once | `requests/immediate-translation.service.ts`, `requests/translations.controller.ts` | `integration/translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-2 Ask for a translation | `requests/requests.service.ts`, `requests/request.schemas.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| UC-3 Translate | `translation/plan.runner.ts`, `translation/block.runner.ts`, `translation/assembly.runner.ts`, `content/*` | `integration/translations.spec.ts`, `unit/content.spec.ts`, `engine/tests` |
| UC-4 Follow and read | `requests/requests.service.ts`, `requests/request.views.ts`, `assembly/subtitle-formats.ts` | `integration/translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-5 Cancel | `requests/request-ledger.ts` | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| UC-6 Orders and events | `orders/order-subscriber.service.ts`, `events/*`, `assembly/content-parts.ts` | `integration/orders.spec.ts`, `integration/publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-7 Operate | `operations/*`, `requests/engine-info.controller.ts`, `worker/service.worker.ts`, `worker/runners/retention.runner.ts` | `integration/worker.spec.ts` |

## Business rules

| Rule | Code | Tests |
|---|---|---|
| BR-1 Limits of the immediate translation | `requests/immediate-translation.service.ts` | `integration/translations.spec.ts` |
| BR-2 A repeated `request.uuid` creates no new work | `requests/requests.service.ts` | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| BR-3 Limits of a request | `requests/requests.service.ts` (`check`) | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| BR-4 Each piece from its own language | `translation/plan.runner.ts`, `translation/assembly.runner.ts`, `content/block-planner.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-5 A pair without a route fails alone | `translation/plan.runner.ts`, `requests/request-ledger.ts` | `integration/translations.spec.ts` |
| BR-6 Times and formats kept | `content/content-units.ts`, `content/document-codec.ts` | `unit/content.spec.ts`, `integration/translations.spec.ts` |
| BR-7 A busy or failing engine | `translation/engine-outcomes.ts`, `queue/base.worker.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-8 Closing a request | `requests/request-ledger.ts` (`closeIfDone`) | `integration/translations.spec.ts`, `integration/worker.spec.ts` |
| BR-9 Own requests only | `requests/requests.service.ts` | `integration/translations.spec.ts` |
| BR-10 Orders in any order | `requests/requests.service.ts` (`cancelOrder`) | `integration/orders.spec.ts` |
| BR-11 Content in parts | `assembly/content-parts.ts`, `translation/assembly.runner.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-12 Events with their change | `events/event-outbox.ts` | `integration/publisher.spec.ts` |
| BR-13 Failed jobs | `worker/service.worker.ts` | `integration/worker.spec.ts` |

## The engine

| Behaviour | Code, under `engine/translation_engine/` | Tests, under `engine/tests/` |
|---|---|---|
| Built-in models and a routes file where the best score wins | `library.py`, `catalogue.py` | `test_catalogue.py` |
| A many-to-many model told both languages, and a language it does not know refused before starting | `models/multilingual.py`, `catalogue.py` | `test_catalogue.py` |
| Weights at their revision not fetched again | `models/weights.py` | `test_catalogue.py` |
| Slots bounded by the memory of the models | `capacity.py`, `catalogue.py` | `test_catalogue.py` |
| Segments joined into sentences and shared back, keeping their count | `sentences.py`, `text.py`, `engine.py` | `test_text.py`, `test_server.py` |
| Broken translations translated again without repetition | `text.py`, `engine.py` | `test_text.py`, `test_server.py` |
| A full engine refuses at once; a pair without a route is refused | `admission.py`, `engine.py` | `test_server.py` |
| The token on every route but health; malformed calls refused | `server.py` | `test_server.py` |

The tests of the control plane talk to a stand-in for the engine with the same interface, `tests/support/fake-engine.ts`; the tests of the engine use the model without weights.

## Configuration and contracts

| Subject | Code | Tests |
|---|---|---|
| Variables validated per process, and `.env.example` listing every variable a process reads | `src/config/schemas/*.ts`, `src/config/environment.validator.ts`, `.env.example` | `unit/environment-example.spec.ts` |
| Service keys and tokens | `auth/*` | `unit/auth.spec.ts` |
| OpenAPI and AsyncAPI contracts | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml` | `contract/openapi.spec.ts`, `contract/asyncapi.spec.ts`, `tools/validate-contracts.mjs` |
| Postman collection written from the contract | `tools/build-postman.mjs` | `node tools/build-postman.mjs --check` in the checks of the repository |
