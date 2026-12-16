---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Code map

| Model element | Kind | Code location | Verified |
| --- | --- | --- | --- |
| Request, Target, Block, Result | tables | `src/database/prisma/schemas/translation.prisma` | yes |
| Job | table | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | yes |
| Message | tables | `src/database/prisma/schemas/resilientmq.prisma` | yes |
| Status changes of requests and languages | class | `src/modules/requests/request-ledger.ts` | yes |
| Request intake and reading | class | `src/modules/requests/requests.service.ts` | yes |
| Immediate translation | class | `src/modules/requests/immediate-translation.service.ts` | yes |
| Request views | class | `src/modules/requests/request.views.ts` | yes |
| HTTP API | controllers | `src/modules/requests/translations.controller.ts`, `engine-info.controller.ts`, `src/modules/operations/operations.controller.ts` | yes |
| Orders | class | `src/modules/orders/order-subscriber.service.ts`, `order-intake.ts`, `src/modules/events/storable-inbox.ts`, `src/modules/requests/order-intake.runner.ts` | yes |
| Units, documents, blocks | classes | `src/modules/content/` | yes |
| Parts and formats of a result | classes | `src/modules/assembly/` | yes |
| Runners of a request | classes | `src/modules/translation/` | yes |
| Client of the engine | class | `src/modules/engine/engine.client.ts` | yes |
| Outbox and publisher | classes | `src/modules/events/event-outbox.ts`, `event-publisher.service.ts` | yes |
| Signatures | classes | `src/modules/events/security/` | yes |
| Job queue | class | `src/modules/queue/process-queue.service.ts` | yes |
| Worker and retention | classes | `src/modules/worker/service.worker.ts`, `runners/retention.runner.ts` | yes |
| Credentials and scopes | classes | `src/modules/auth/` | yes |
| Configuration per process | schemas | `src/config/schemas/` | yes |
| Translation engine | package | `engine/translation_engine/` | yes |
| Catalogue of models and routes | modules | `engine/translation_engine/library.py`, `catalogue.py` | yes |
| HTTP API contract | file | `docs/api/openapi.yaml` | yes |
| Messages contract | file | `docs/api/asyncapi.yaml` | yes |
