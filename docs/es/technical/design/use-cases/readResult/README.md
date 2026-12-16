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
| `ResultQuerySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.result`, `liveResult`, `visible` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestViews.result` | vista | `src/modules/requests/request.views.ts` |
| `TimedTextFormats` | formatos | `src/modules/assembly/timed-text-formats.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/translations/{uuid}/targets/{language}/result` | `format` (`json`, `vtt`, `srt`, `text`) | `200` el contenido; en JSON `request`, `target` (`language`, `routes`, `copied`, `untranslated`, `review`, `item_count`, `sha256`, `bytes`, `content`), `metrics`, `expires_at` | `400`, `401`, `403`, `404 not_found`, `409 result_not_ready`, `410 result_canceled`, `410 result_failed`, `410 result_expired`, `422 format_unsupported`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request`, `translation.target` | lee, `review` incluido |
| `translation.result` | lee, con `expires_at > now()` según el reloj de la base de datos |
