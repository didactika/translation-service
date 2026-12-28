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
| `AuthGuard`, `RequestLimiter`, `@RequireScope("translations:write")` | seguridad | `src/modules/auth/auth.guard.ts`, `request-limiter.ts` |
| `TranslationBodySchema`, `ContentSchema`, `NoQuerySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.submit`, `check`, `store`, `insert`, `repeated` | servicio | `src/modules/requests/requests.service.ts` |
| `ContentUnitsBuilder.of` | dominio | `src/modules/content/content-units.ts` |
| `QueuePriority.of` | orden de la cola | `src/modules/requests/queue-priority.ts` |
| `AuditService.record` | auditoría | `src/modules/audit/audit.service.ts` |
| `RequestViews.translation` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

### Comprobación de la petición

![Comprobación de la petición](./sequence.svg)

### Guardado

![Guardado](./sequence-store.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/translations` | `request` (`uuid`, `reference`, `priority`), `source_language`, `target_languages`, `content` (`texts`, `segments` o `document` con `format`) | `201` nueva o `200` repetida, con la solicitud y sus destinos | `400 invalid_request`, `401`, `403`, `409 request_uuid_taken`, `413`, `415`, `422 content_invalid`, `422 content_too_large`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | inserta `QUEUED` con su contenido (`ON CONFLICT DO NOTHING`), o lee |
| `translation.target` | inserta uno `PENDING` por idioma |
| `operations.process_queue` | inserta `TRANSLATION_PLAN` |
| `operations.audit_log` | inserta `request_translation` |
