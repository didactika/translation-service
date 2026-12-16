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
| `ImmediateTranslationService.translate` | servicio | `src/modules/requests/immediate-translation.service.ts:35` | sí |
| `ImmediateTranslationSchema` | esquema | `src/modules/requests/request.schemas.ts:96` | sí |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| translates loose texts at once, without storing anything | flujo principal, RN-014 | `tests/integration/translations.spec.ts:165` |
| answers every operation as the contract describes | contrato | `tests/contract/openapi.spec.ts:51` |
| texts are translated one by one | flujo principal | `engine/tests/test_server.py:57` |
