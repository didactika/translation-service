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
| `ImmediateTranslationService` | servicio | `src/modules/requests/immediate-translation.service.ts` |
| `EngineClient.translate` | cliente | `src/modules/engine/engine.client.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/translate` | `source_language`, `target_language`, `texts` | `200` `texts`, `route` | `400`, `401`, `403`, `422 content_too_large`, `422 pair_unsupported`, `503 engine_busy`, `503 engine_unavailable` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.webservice_log` | inserta la llamada al motor |
