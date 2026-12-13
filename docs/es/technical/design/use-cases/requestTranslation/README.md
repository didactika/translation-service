---
id: UC-002
name: requestTranslation
title: Pedir una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una traducción — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranslation/README.md) | [Análisis](../../../analysis/use-cases/requestTranslation/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/requestTranslation/README.md) | [Pruebas](../../../implementation/use-cases/requestTranslation/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/requestTranslation/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranslationsController.create` | ruta HTTP | `src/modules/requests/translations.controller.ts` |
| `RequestsService.submit`, `check`, `store` | servicio | `src/modules/requests/requests.service.ts` |
| `TranslationBodySchema`, `ContentSchema` | esquema | `src/modules/requests/request.schemas.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/translations` | `request` (`uuid`, `reference`, `priority`), `source_language`, `target_languages`, `content` | `201` nueva o `200` repetida, con la solicitud | `400`, `401`, `403`, `409 request_uuid_taken`, `422 content_too_large` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | inserta o lee |
| `translation.target` | inserta uno por idioma |
| `operations.process_queue` | inserta `TRANSLATION_PLAN` |
| `operations.audit_log` | inserta |
