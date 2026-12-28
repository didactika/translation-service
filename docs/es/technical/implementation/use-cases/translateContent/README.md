---
id: UC-004
name: translateContent
title: Traducir el contenido
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Traducir el contenido — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateContent/README.md) | [Análisis](../../../analysis/use-cases/translateContent/README.md) | [Diseño](../../../design/use-cases/translateContent/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/translateContent/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/translateContent/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `ServiceWorker.claimCondition` | worker | `src/modules/worker/service.worker.ts:113` | sí |
| `ServiceWorker.saveResult` | worker | `src/modules/worker/service.worker.ts:140` | sí |
| `BlockFairShare.condition` | worker | `src/modules/worker/block-fair-share.ts:50` | sí |
| `PlanRunner.run` | ejecutor | `src/modules/translation/plan.runner.ts:54` | sí |
| `PlanRunner.planTarget` | ejecutor | `src/modules/translation/plan.runner.ts:84` | sí |
| `PlanRunner.commit` | ejecutor | `src/modules/translation/plan.runner.ts:102` | sí |
| `ContentUnitsBuilder.of`, `assemble` | dominio | `src/modules/content/content-units.ts:17`, `src/modules/content/content-units.ts:44` | sí |
| `DocumentCodec` | dominio | `src/modules/content/document-codec.ts:36` | sí |
| `BlockPlanner.plan` | dominio | `src/modules/content/block-planner.ts:21` | sí |
| `BlockRunner.run` | ejecutor | `src/modules/translation/block.runner.ts:66` | sí |
| `BlockRunner.problemOf` | ejecutor | `src/modules/translation/block.runner.ts:127` | sí |
| `BlockRunner.brokenOf` | ejecutor | `src/modules/translation/block.runner.ts:149` | sí |
| `BlockRunner.broken` (vuelve a pedir y después falla) | ejecutor | `src/modules/translation/block.runner.ts:159` | sí |
| `BlockRunner.save` (writes `broken`) | ejecutor | `src/modules/translation/block.runner.ts:214` | sí |
| `EngineOutcomes.judge` | dominio | `src/modules/translation/engine-outcomes.ts:51` | sí |
| `AssemblyRunner.run` (builds `review`) | ejecutor | `src/modules/translation/assembly.runner.ts:58` | sí |
| `AssemblyRunner.commit` (writes `review`) | ejecutor | `src/modules/translation/assembly.runner.ts:125` | sí |
| `ContentParts.fingerprint`, `split` | eventos | `src/modules/assembly/content-parts.ts:35`, `src/modules/assembly/content-parts.ts:50` | sí |
| `RequestLedger.lock` | registro | `src/modules/requests/request-ledger.ts:66` | sí |
| `RequestLedger.waiting` | registro | `src/modules/requests/request-ledger.ts:114` | sí |
| `RequestLedger.fail` | registro | `src/modules/requests/request-ledger.ts:130` | sí |
| `RequestLedger.failTarget` | registro | `src/modules/requests/request-ledger.ts:161` | sí |
| `RequestLedger.closeIfDone` | registro | `src/modules/requests/request-ledger.ts:188` | sí |
| `EngineClient.routes`, `translate` | cliente | `src/modules/engine/engine.client.ts:151`, `src/modules/engine/engine.client.ts:112` | sí |
| `TranslationEngine.translate` (`broken_items`) | motor | `engine/translation_engine/engine.py:54` | sí |
| `TranslationEngine._translate_checked` | motor | `engine/translation_engine/engine.py:103` | sí |
| `looks_broken`, `repeats_itself` | motor | `engine/translation_engine/text.py:55`, `engine/translation_engine/text.py:75` | sí |
| `Catalogue.route` | motor | `engine/translation_engine/catalogue.py:154` | sí |
| Frases y su reparto | motor | `engine/translation_engine/sentences.py`, `engine/translation_engine/text.py:211` | sí |
| Adaptadores de los modelos | motor | `engine/translation_engine/models/` | sí |
| Huecos, hilos y lotes | motor | `engine/translation_engine/capacity.py`, `engine/translation_engine/admission.py:20` | sí |
| Interfaz HTTP del motor | motor | `engine/translation_engine/server.py:27` | sí |
| Migración `review_of_broken_units` | base de datos | `src/database/prisma/migrations/20261217100000_review_of_broken_units/migration.sql:2` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates timed segments into several languages, block by block, keeping their times | S1, flujo principal | `tests/integration/translations.spec.ts:55` |
| translates each segment from its own language, copies what is already in the target, and leaves out a language without route | S2, RN-003 | `tests/integration/translations.spec.ts:104` |
| translates a Markdown document and keeps its format | S3, RN-005 | `tests/integration/translations.spec.ts:150` |
| translates the text of Markdown and keeps its markup, code and link targets | S3, RN-005 | `tests/unit/content.spec.ts:32` |
| segments are translated as sentences and shared back keeping their count | S4, paso 6 | `engine/tests/test_server.py:65` |
| a broken result is translated again without repetition | S5, paso 7 | `engine/tests/test_server.py:73` |
| fails a target language without route from the main language and completes the others | S6, A1, RN-004 | `tests/integration/translations.spec.ts:122` |
| keeps an answer whose broken items the engine names, leaves them empty and lists them for review instead of failing the language | S7, A3, A4, RN-020, RN-023 | `tests/integration/engine-answers.spec.ts:93` |
| lists nothing for review when every item is translated | S7, A4 | `tests/integration/engine-answers.spec.ts:110` |
| a text that stays broken is left empty and its position returned | S8, A3 | `engine/tests/test_server.py:100` |
| broken sentences name every segment they cover | S8, A3 | `engine/tests/test_server.py:109` |
| a repetition the source already has is not broken | S9, RN-024 | `engine/tests/test_text.py:66` |
| loops and debris look broken and normal text does not | S9, paso 7 | `engine/tests/test_text.py:12` |
| waits without spending an attempt while the engine is full, and tries again when it fails | S10, A5, A7, RN-006 | `tests/integration/translations.spec.ts:198` |
| waits for a model the engine is loading, and fails the target with model_not_resident once it says so too often | S11, A5, E4 | `tests/integration/engine-answers.spec.ts:129` |
| waits for an engine that hangs, without spending an attempt, and the request says what it waits for | S12, A6 | `tests/integration/engine-answers.spec.ts:144` |
| never spends an attempt on an engine that does not answer, even past the grace, which counts from the job's own first call | S12, A6 | `tests/integration/engine-answers.spec.ts:179` |
| ends a call that never goes idle at ENGINE_TIMEOUT_MS from its start | A6 | `tests/integration/engine-answers.spec.ts:165` |
| keeps no short answer, nor broken items the engine does not name: asks again up to BLOCK_BROKEN_RETRIES times, then fails the target with translation_broken | S13, A8, E3, RN-020 | `tests/integration/engine-answers.spec.ts:78` |
| keeps an answer only with one translation per item and none broken | A8 | `tests/unit/content.spec.ts:221` |
| drops the answer of a block that was being translated when its request was canceled | S14, A9 | `tests/integration/api-edges.spec.ts:302` |
| a call whose every text is broken fails | S15, E2 | `engine/tests/test_server.py:123` |
| fails a target none of whose texts can be translated, without holding back the others | S15, E2 | `tests/integration/translations.spec.ts:217` |
| fails the target at once when the engine refuses a call it says cannot work again, whatever the code | S16, E4 | `tests/integration/engine-answers.spec.ts:119` |
| fails the target language, closes the request and raises the alert when a block runs out of attempts | S17, E4, RN-013 | `tests/integration/worker.spec.ts:67` |
| fails the target language with engine_unavailable when a block waited for the engine longer than the worker allows | S17, E4 | `tests/integration/worker.spec.ts:85` |
| fails the whole request when its plan runs out of attempts | S18, E1 | `tests/integration/worker.spec.ts:98` |
| fails a target at once, without saying it is assembling, when its result does not fit in events | S19, E5 | `tests/integration/request-lifecycle.spec.ts:105` |
| fails the request when no target language can be translated | S20, RN-007 | `tests/integration/translations.spec.ts:138` |
| gives two requests one slot each: 2 blocks each | S21, paso 5 | `tests/integration/fair-share.spec.ts:89` |
| locks the request before its target, so that failing a target and canceling never wait for each other in a cycle | S22, RN-022 | `tests/integration/request-lifecycle.spec.ts:81` |
| translates a block from its own row, without reading the content of its request | paso 6 | `tests/integration/engine-answers.spec.ts:208` |
| cuts segments into runs of one language, in order | paso 3 | `tests/unit/content.spec.ts:106` |
| puts translated units back, marking the ones left in another language | paso 9 | `tests/unit/content.spec.ts:92` |
| waits without an attempt when the engine is full, tries again when it failed, fails on a pair without route | RN-006 | `tests/unit/content.spec.ts:183` |
| a routes file mixes models and the best score wins | RN-016 | `engine/tests/test_catalogue.py:42` |
| Sin prueba automática de un destino sin nada que traducir ni de un bloque que no coincide con sus piezas | A2, E6 | — |
