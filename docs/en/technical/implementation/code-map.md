---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Code map

| Model element | Kind | Code location | Verified |
| --- | --- | --- | --- |
| Request, Target, Block, Result | tables | `src/database/prisma/schemas/translation.prisma` (`target.review`, `block.broken` included) | yes |
| Pieces left for review | type | `src/types/translation/translation.types.d.ts` (`ReviewItem`) | yes |
| Job | table | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | yes |
| Message | tables | `src/database/prisma/schemas/resilientmq.prisma` | yes |
| Status changes of requests and languages | class | `src/modules/requests/request-ledger.ts:40` | yes |
| Request intake and reading | class | `src/modules/requests/requests.service.ts:36` | yes |
| Immediate translation | class | `src/modules/requests/immediate-translation.service.ts:21` | yes |
| Request views | class | `src/modules/requests/request.views.ts:9` | yes |
| HTTP API | controllers | `src/modules/requests/translations.controller.ts:22`, `src/modules/requests/engine-info.controller.ts:10`, `src/modules/operations/operations.controller.ts:10`, `src/modules/contracts/contracts.controller.ts:12` | yes |
| Orders | classes | `src/modules/orders/order-subscriber.service.ts:29`, `src/modules/orders/order-intake.ts:26`, `src/modules/events/storable-inbox.ts:16`, `src/modules/requests/order-intake.runner.ts:29` | yes |
| Alerts of failed jobs | class | `src/modules/requests/job-failure-notice.ts:11` | yes |
| Units, documents, blocks | classes | `src/modules/content/content-units.ts:9`, `src/modules/content/document-codec.ts:36`, `src/modules/content/block-planner.ts:12` | yes |
| Parts and formats of a result | classes | `src/modules/assembly/content-parts.ts:15`, `src/modules/assembly/timed-text-formats.ts:7` | yes |
| Runners of a request | classes | `src/modules/translation/plan.runner.ts:32`, `src/modules/translation/block.runner.ts:43`, `src/modules/translation/assembly.runner.ts:37` | yes |
| Answers kept and broken positions | methods | `src/modules/translation/block.runner.ts:127` (`problemOf`), `src/modules/translation/block.runner.ts:149` (`brokenOf`) | yes |
| Verdict on an error of the engine | class | `src/modules/translation/engine-outcomes.ts:41` | yes |
| Client of the engine | class | `src/modules/engine/engine.client.ts:55` | yes |
| Outbox and publisher | classes | `src/modules/events/event-outbox.ts:24`, `src/modules/events/event-publisher.service.ts:17` | yes |
| Signatures | classes | `src/modules/events/security/` | yes |
| Job queue | class | `src/modules/queue/process-queue.service.ts:25` | yes |
| Worker, fair share and retention | classes | `src/modules/worker/service.worker.ts:57`, `src/modules/worker/block-fair-share.ts:42`, `src/modules/worker/runners/retention.runner.ts:18` | yes |
| Contracts served | class | `src/modules/contracts/contract-documents.ts:17` | yes |
| Credentials and scopes | classes | `src/modules/auth/` | yes |
| Configuration per process | schemas | `src/config/schemas/` | yes |
| Translation engine | class | `engine/translation_engine/engine.py:40` | yes |
| Broken translations | functions | `engine/translation_engine/text.py:55` (`looks_broken`), `engine/translation_engine/engine.py:103` (`_translate_checked`) | yes |
| Catalogue of models and routes | modules | `engine/translation_engine/library.py`, `engine/translation_engine/catalogue.py:89` | yes |
| Interface of the engine | module | `engine/translation_engine/server.py:27` | yes |
| HTTP API contract | file | `docs/api/openapi.yaml` | yes |
| Messages contract | file | `docs/api/asyncapi.yaml` | yes |
