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
| `PlanRunner` | ejecutor | `src/modules/translation/plan.runner.ts:32` | sí |
| `ContentUnitsBuilder` | dominio | `src/modules/content/content-units.ts` | sí |
| `DocumentCodec` | dominio | `src/modules/content/document-codec.ts` | sí |
| `MarkdownInlineScanner`, `MarkdownTableSeparator`, `HtmlTokenScanner`, `SortedPositions` | dominio | `src/modules/content/` | sí |
| `BlockPlanner` | dominio | `src/modules/content/block-planner.ts` | sí |
| `BlockRunner` | ejecutor | `src/modules/translation/block.runner.ts:43` | sí |
| `EngineOutcomes` | dominio | `src/modules/translation/engine-outcomes.ts` | sí |
| `AssemblyRunner` | ejecutor | `src/modules/translation/assembly.runner.ts:37` | sí |
| `RequestLedger.failTarget`, `closeIfDone` | registro | `src/modules/requests/request-ledger.ts:161`, `:188` | sí |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` | sí |
| Catalogue of models and routes | motor | `engine/translation_engine/library.py`, `engine/translation_engine/catalogue.py` | sí |
| Adaptadores de los modelos | motor | `engine/translation_engine/models/` | sí |
| Sentences, alignment and broken translations | motor | `engine/translation_engine/sentences.py`, `engine/translation_engine/text.py` | sí |
| Huecos, hilos y lotes | motor | `engine/translation_engine/capacity.py`, `engine/translation_engine/admission.py` | sí |
| Interfaz HTTP del motor | motor | `engine/translation_engine/server.py` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates each segment from its own language, copies what is already in the target, and leaves out a language without route | RN-003 | `tests/integration/translations.spec.ts:104` |
| fails a target language without route from the main language and completes the others | RN-004, A1 | `tests/integration/translations.spec.ts:122` |
| fails the request when no target language can be translated | RN-007 | `tests/integration/translations.spec.ts:138` |
| translates a Markdown document and keeps its format | RN-005 | `tests/integration/translations.spec.ts:150` |
| waits without spending an attempt while the engine is full, and tries again when it fails | RN-006, A2 | `tests/integration/translations.spec.ts:186` |
| fails a target whose text cannot be translated, without holding back the others | A3 | `tests/integration/translations.spec.ts:122` |
| cuts segments into runs of one language, in order | flujo principal | `tests/unit/content.spec.ts:106` |
| translates the text of Markdown and keeps its markup, code and link targets | RN-005 | `tests/unit/content.spec.ts:32` |
| segments are translated as sentences and shared back keeping their count | RN-005 | `engine/tests/test_server.py:65` |
| a routes file mixes models and the best score wins | RN-016 | `engine/tests/test_catalogue.py:42` |
| a broken result is translated again without repetition | A3 | `engine/tests/test_server.py:73` |
