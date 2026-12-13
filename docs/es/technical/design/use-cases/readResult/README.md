---
id: UC-006
name: readResult
title: Leer un resultado traducido
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Leer un resultado traducido — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | [Análisis](../../../analysis/use-cases/readResult/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/readResult/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranslationsController.result` | ruta HTTP | `src/modules/requests/translations.controller.ts` |
| `RequestsService.result` | servicio | `src/modules/requests/requests.service.ts` |
| `SubtitleFormats` | formatos | `src/modules/assembly/subtitle-formats.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `format` (`json`, `vtt`, `srt`, `text`, `document`) | `200` el contenido | `404`, `409 result_not_ready`, `410 result_expired`, `422 format_unsupported` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.target`, `result` | lee |
