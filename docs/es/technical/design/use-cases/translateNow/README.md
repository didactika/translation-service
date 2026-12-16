---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Traducir textos cortos al momento — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateNow/README.md) | [Análisis](../../../analysis/use-cases/translateNow/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/translateNow/README.md) | [Pruebas](../../../implementation/use-cases/translateNow/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/translateNow/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranslationsController.translate` | ruta HTTP | `src/modules/requests/translations.controller.ts` |
| `ImmediateTranslationSchema`, `NoQuerySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `ImmediateTranslationService.translate` | servicio | `src/modules/requests/immediate-translation.service.ts` |
| `EngineClient.translate` (urgente) | cliente | `src/modules/engine/engine.client.ts` |
| `TranslationEngine.translate`, `_translate_checked`, `looks_broken` | motor | `engine/translation_engine/engine.py`, `text.py` |
| `Slots.take` (urgente) | motor | `engine/translation_engine/admission.py` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/translate` | `source_language`, `target_language`, `texts` | `200` `source_language`, `target_language`, `texts` (uno por texto, en orden; un texto que sigue roto, tal como lo escribió el modelo), `route` (`model`, `score`), `errors` (`[{index, code}]`) | `400`, `401`, `403`, `422 content_too_large`, `422 pair_unsupported`, `422 translation_broken` (todos los textos rotos), `429`, `503 engine_busy`, `503 engine_unavailable` |
| `POST /engine/v1/translate` (`X-Engine-Priority: urgent`) | `source`, `target`, `kind: texts`, `items`, `keep_broken: true` | `items`, `route`, `broken`, `broken_items` | `400 invalid_request`, `401`, `422 pair_unsupported`, `422 translation_broken`, `429 engine_full` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.engine_call` | una fila por la llamada (clave `immediate:`), `completed`, o `failed` cuando falla; nunca los textos |
