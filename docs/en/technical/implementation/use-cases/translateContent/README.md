---
id: UC-004
name: translateContent
title: Translate content
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Translate content — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/translateContent/README.md) | [Analysis](../../../analysis/use-cases/translateContent/README.md) | [Design](../../../design/use-cases/translateContent/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/translateContent/README.md#tests) |

Design: [README](../../../design/use-cases/translateContent/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `PlanRunner` | runner | `src/modules/translation/plan.runner.ts:32` | yes |
| `ContentUnitsBuilder` | domain | `src/modules/content/content-units.ts` | yes |
| `DocumentCodec` | domain | `src/modules/content/document-codec.ts` | yes |
| `MarkdownInlineScanner`, `MarkdownTableSeparator`, `HtmlTokenScanner`, `SortedPositions` | domain | `src/modules/content/` | yes |
| `BlockPlanner` | domain | `src/modules/content/block-planner.ts` | yes |
| `BlockRunner` | runner | `src/modules/translation/block.runner.ts:43` | yes |
| `EngineOutcomes` | domain | `src/modules/translation/engine-outcomes.ts` | yes |
| `AssemblyRunner` | runner | `src/modules/translation/assembly.runner.ts:37` | yes |
| `RequestLedger.failTarget`, `closeIfDone` | ledger | `src/modules/requests/request-ledger.ts:161`, `:188` | yes |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` | yes |
| Catalogue of models and routes | engine | `engine/translation_engine/library.py`, `engine/translation_engine/catalogue.py` | yes |
| Adapters of the models | engine | `engine/translation_engine/models/` | yes |
| Sentences, alignment and broken translations | engine | `engine/translation_engine/sentences.py`, `engine/translation_engine/text.py` | yes |
| Slots, threads and batches | engine | `engine/translation_engine/capacity.py`, `engine/translation_engine/admission.py` | yes |
| HTTP interface of the engine | engine | `engine/translation_engine/server.py` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| translates each segment from its own language, copies what is already in the target, and leaves out a language without route | RN-003 | `tests/integration/translations.spec.ts:104` |
| fails a target language without route from the main language and completes the others | RN-004, A1 | `tests/integration/translations.spec.ts:122` |
| fails the request when no target language can be translated | RN-007 | `tests/integration/translations.spec.ts:138` |
| translates a Markdown document and keeps its format | RN-005 | `tests/integration/translations.spec.ts:150` |
| waits without spending an attempt while the engine is full, and tries again when it fails | RN-006, A2 | `tests/integration/translations.spec.ts:186` |
| fails a target whose text cannot be translated, without holding back the others | A3 | `tests/integration/translations.spec.ts:122` |
| cuts segments into runs of one language, in order | main flow | `tests/unit/content.spec.ts:106` |
| translates the text of Markdown and keeps its markup, code and link targets | RN-005 | `tests/unit/content.spec.ts:32` |
| segments are translated as sentences and shared back keeping their count | RN-005 | `engine/tests/test_server.py:65` |
| a routes file mixes models and the best score wins | RN-016 | `engine/tests/test_catalogue.py:42` |
| a broken result is translated again without repetition | A3 | `engine/tests/test_server.py:73` |
