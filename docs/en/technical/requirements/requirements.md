---
id: RQ
status: draft
origin: code
sourceOfTruth: code
---

# Requirements catalogue

## Functional

| ID | Requirement | Priority | Origin | Use cases |
| --- | --- | --- | --- | --- |
| RF-001 | A requester can have a few short texts translated in the same call, without storing anything. | Must | `TranslationsController.translate`, `ImmediateTranslationService` | UC-001 |
| RF-002 | A requester can ask for the translation of loose texts, timed segments or a document in plain text, Markdown or HTML into one or more languages, with its own `request.uuid`, a `reference` and a priority. | Must | `TranslationsController.create` | UC-002 |
| RF-003 | The service translates each piece from its own language, keeps the times of segments and the markup of documents, and moves each target language on its own. | Must | `PlanRunner`, `BlockRunner`, `AssemblyRunner` | UC-004 |
| RF-004 | The operator chooses the models by configuration, from OPUS-MT, NLLB-200 and M2M100, or with a routes file that gives each pair to the best model. | Must | `engine/translation_engine/library.py`, `catalogue.py` | UC-004 |
| RF-005 | A requester can read the status, history and languages of a request and list its requests by status or `reference`, page by page. | Must | `RequestsService.get`, `list` | UC-005 |
| RF-006 | A requester can read the result of each language as soon as it is done: segments as JSON, WebVTT, SubRip or text; a document in its own format; texts as JSON. | Must | `RequestsService.result`, `TimedTextFormats` | UC-006 |
| RF-007 | Another service can ask for a translation and cancel it with the orders `translate_content` and `cancel_translation` on the message bus. | Must | `OrderSubscriberService` | UC-003, UC-007 |
| RF-008 | The service publishes `translation_started`, one `translation_completed` or `translation_failed` per language, `translation_request_completed`, `translation_canceled` and `notification_generated`. | Must | `EventOutbox`, `EventPublisherService` | UC-003, UC-009 |
| RF-009 | A request can be canceled over HTTP or by order; its work stops and its content and results are erased. | Must | `RequestLedger.cancel` | UC-007 |
| RF-010 | A requester can read the routes of the service, each pair with its model and score, and the languages with their targets. | Should | `EngineInfoController.routes`, `languages` | UC-008 |
| RF-011 | The operator can read health, the queue, metrics as JSON or Prometheus text, and the capacity of the engine. | Must | `OperationsController`, `EngineInfoController.capacity` | UC-009 |
| RF-012 | The service deletes results, requests, jobs, call logs, audit entries, messages and metrics past their retention. | Must | `RetentionRunner` | UC-009 |
| RF-013 | The operator can create service keys and the keys that sign messages with the `keys` command. | Must | `main.keys` | UC-010 |

## Non-functional

| ID | Quality attribute | Requirement | Measure | Priority |
| --- | --- | --- | --- | --- |
| RNF-001 | Performance | The model is the only bottleneck. | Without a model, the control plane handled about 1,275 segment translations per second on a workstation with 32 cores and 24 GiB for Docker | Must |
| RNF-002 | Quality | As good as the best engine measured, on processors. | OPUS-MT: COMET 87.4 against 87.7 for the best engine measured, at 171 words per second on 8 cores | Must |
| RNF-003 | Reliability | A crash repeats at most the blocks that were running, and no work is done twice; a failing language does not hold back the others. | Jobs claimed with `FOR UPDATE SKIP LOCKED` under a lease; tested with one language failing and the others completing | Must |
| RNF-004 | Capacity | The engine never runs out of memory; it admits work by slots within `ENGINE_MEMORY_SHARE` and answers `429` when full. | `engine/translation_engine/capacity.py`, `admission.py` | Must |
| RNF-005 | Security | Every route but health needs a service key or a token with its scope, and the engine has no public port. | `AuthGuard`, `@RequireScope`; engine reachable only with its token on the internal network | Must |
| RNF-006 | Security | Messages can be signed and checked, each separately and only when configured. | `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_TRUSTED_KEYS_FILE` | Should |
| RNF-007 | Privacy | Content is erased when its request ends, results after `RESULT_RETENTION_HOURS`, and the call log and the audit log never hold content or credentials. | `RequestLedger`, `RetentionRunner`, `AuditService` | Must |
| RNF-008 | Operability | Each process validates only the variables it reads and stops at start with every problem listed. | `src/config/environment.validator.ts` | Must |
| RNF-009 | Interoperability | The HTTP API follows OpenAPI 3.1 and the messages AsyncAPI 3.0, and the tests check the service against both. | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml`, `tests/contract/` | Must |
