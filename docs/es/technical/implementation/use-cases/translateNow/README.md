---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Traducir textos cortos al momento — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateNow/README.md) | [Análisis](../../../analysis/use-cases/translateNow/README.md) | [Diseño](../../../design/use-cases/translateNow/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/translateNow/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/translateNow/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranslationsController.translate` | controlador | `src/modules/requests/translations.controller.ts:131` | sí |
| `ImmediateTranslationSchema` | esquema | `src/modules/requests/request.schemas.ts:96` | sí |
| `ImmediateTranslationService.translate` | servicio | `src/modules/requests/immediate-translation.service.ts:37` | sí |
| `EngineClient.translate` | cliente | `src/modules/engine/engine.client.ts:112` | sí |
| `EngineCallKeys.immediate` | cliente | `src/modules/engine/engine-call-keys.ts:28` | sí |
| `TranslationEngine.translate` | motor | `engine/translation_engine/engine.py:54` | sí |
| `TranslationEngine._translate_checked` | motor | `engine/translation_engine/engine.py:103` | sí |
| `looks_broken` | motor | `engine/translation_engine/text.py:55` | sí |
| `Slots.take` (urgent) | motor | `engine/translation_engine/admission.py:36` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates loose texts at once, without storing anything | S1, flujo principal, A1, E3, E4, E6 | `tests/integration/translations.spec.ts:165` |
| answers 401 without a valid credential and 403 without the scope of the route | S2, E1 | `tests/integration/api-edges.spec.ts:194` |
| refuses with 400 every body that does not follow the schema, and stores nothing | S3, E2 | `tests/integration/api-edges.spec.ts:60` |
| refuses with 400 a query parameter the route does not take | S3, E2 | `tests/integration/api-edges.spec.ts:128` |
| divides the slots among the worker replicas, and never in the API, whose calls are urgent | S4, paso 3 | `tests/integration/engine-answers.spec.ts:239` |
| an urgent request waits and gets the next free slot before anyone else | S5, paso 3 | `engine/tests/test_admission.py:19` |
| an urgent request gives up when no slot frees in time | S5, E4 | `engine/tests/test_admission.py:50` |
| a text that stays broken is left empty and its position returned | S6, A2, RN-025 | `engine/tests/test_server.py:100` |
| a call whose every text is broken fails, unless the caller keeps broken texts | RN-025 | `engine/tests/test_server.py:123`, `:138` |
| a caller that keeps broken texts gets what the model wrote and their positions | S6, A2 | `engine/tests/test_server.py:129` |
| answers a text translated broken as the model wrote it, named in errors, even when every text is broken | S6, S7, A2, A3 | `tests/integration/translations.spec.ts:186` |
| Sin prueba automática de `/v1/translate` con el motor ausente | E5 | — |
