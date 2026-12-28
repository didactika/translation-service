---
id: UC-002
name: requestTranslation
title: Pedir una traducción
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/translations
requirement: RF-002
includes: translateContent
extends: 
---

# UC-002 Pedir una traducción

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/requestTranslation/README.md) | [Diseño](../../../design/use-cases/requestTranslation/README.md) | [Implementación](../../../implementation/use-cases/requestTranslation/README.md) | [Pruebas](../../../implementation/use-cases/requestTranslation/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Traducir textos sueltos, segmentos con tiempos o un documento entero a uno o varios idiomas. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `POST /v1/translations` |
| Requisito | RF-002 |
| Entidades del dominio | Solicitud, Contenido, Destino, Trabajo, Credencial |

## Contexto

Una aplicación tiene segmentos con tiempos, un documento o muchos textos que traducir a varios idiomas. Lo pide una vez, con el idioma principal del contenido y los idiomas de destino, y sigue la solicitud o lee cada idioma en cuanto termina. Pedir es idempotente, así que un cliente que no sabe si su solicitud llegó puede enviarla otra vez con el mismo `request.uuid`.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Una solicitud por `request.uuid`; un rechazo inmediato, sin guardar nada, cuando el cuerpo o el contenido no son aceptables. |
| Otros solicitantes | Nadie puede quedarse nunca con su `request.uuid`. |
| Operador | El contenido que supera los límites nunca llega a la cola; cada solicitud creada deja una entrada de auditoría sin contenido. |

## Precondiciones

- El solicitante tiene `translations:write` y está dentro de los límites de frecuencia.

## Postcondiciones

- Éxito: Existe una solicitud en `queued`, con un destino por idioma en `pending` y su trabajo `TRANSLATION_PLAN` en la cola; el registro de auditoría tiene `request_translation`. O se devuelve la solicitud que el mismo solicitante ya había guardado con el mismo `request.uuid`.
- Fallo: No se guarda nada; la respuesta es un documento de problema.
- Garantía mínima: nunca hay más de una solicitud por `request.uuid`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/translations` con `source_language`, `target_languages`, `content` (`texts`, `segments` o `document` en `plain`, `markdown` o `html`) y, si quiere, `request.uuid`, `reference` y `priority`. | Identifica la credencial y comprueba `translations:write` y que no haya consulta. |
| 2 |  | Valida el cuerpo con su esquema, pasa a minúsculas los códigos de idioma y quita los idiomas de destino repetidos. |
| 3 |  | Comprueba que el contenido se puede guardar y descomponer en piezas. |
| 4 |  | Comprueba los límites: `MAX_TARGETS`, `MAX_UNITS`, `MAX_CHARACTERS` y `UNIT_MAX_CHARACTERS`. |
| 5 |  | En una sola transacción guarda la solicitud en `queued`, un destino por idioma en `pending` y `TRANSLATION_PLAN`, por delante de las órdenes del bus, según su prioridad. |
| 6 |  | Anota `request_translation` en el registro de auditoría. |
| 7 | Recibe `201` con la solicitud y sus destinos. |  |
| 8 |  | El trabajo sigue en [Traducir el contenido](../translateContent/README.md). |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 5 | El mismo solicitante ya envió este `request.uuid`. | Responde `200` con la solicitud guardada; no crea trabajo. | Fin |
| A2 | 5 | El mismo `request.uuid` se envía varias veces a la vez. | Exactamente una llamada lo guarda; las demás lo encuentran y responden `200`, o `409` si son de otro solicitante. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial válida, falta `translations:write` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1, 2 | Un parámetro de consulta, o un cuerpo que no es JSON, es demasiado grande o no sigue el esquema. | Responde `400`, `413` o `415`; no se guarda nada. | Fin |
| E3 | 3 | El contenido tiene NUL o media pareja sustituta, o no se puede descomponer. | Responde `422 content_invalid`; no se guarda nada. | Fin |
| E4 | 4 | El contenido supera un límite. | Responde `422 content_too_large`; no se guarda nada. | Fin |
| E5 | 5 | Otro solicitante usó este `request.uuid`. | Responde `409 request_uuid_taken`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo; uno usado por otro solicitante se rechaza. |
| RN-002 | Se rechaza el contenido que supera `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` o `MAX_TARGETS`. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `translations:write`. |
| RNF-007 | La entrada de auditoría guarda quién, qué y el `uuid`, nunca el contenido. |
| RNF-009 | El cuerpo, las respuestas y los problemas siguen `docs/api/openapi.yaml`. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Después del paso 7 | Incluye [Traducir el contenido](../translateContent/README.md) (UC-004). |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Segmentos traducidos a varios idiomas, conservando sus tiempos | `tests/integration/translations.spec.ts:55` |
| S2 | A1 y E5 | `201`, `200`, `409 request_uuid_taken`; una sola planificación | `tests/integration/translations.spec.ts:249` |
| S3 | A2 | Una sola solicitud cuando se pide el mismo `request.uuid` a la vez | `tests/integration/api-edges.spec.ts:276` |
| S4 | E2 y E4 | Contenido por encima de sus límites y cuerpos fuera del esquema rechazados | `tests/integration/translations.spec.ts:259`, `tests/integration/api-edges.spec.ts:60` |
| S5 | E2 | `415`, `400` para JSON roto y `413` por encima del límite | `tests/integration/api-edges.spec.ts:111` |
| S6 | E3 | Contenido que no se puede guardar rechazado con `422 content_invalid`, nunca `500` | `tests/integration/request-lifecycle.spec.ts:50`, `tests/integration/api-edges.spec.ts:367` |
| S7 | E1 | `401` y `403` | `tests/integration/api-edges.spec.ts:194` |
| S8 | E5 | Un `request.uuid` de otro solicitante rechazado, también con `translations:read_all` | `tests/integration/api-edges.spec.ts:252` |
| S9 | Paso 2 | Textos como cadenas u objetos; idiomas de destino repetidos eliminados | `tests/unit/content.spec.ts:155` |
| S10 | Paso 5 | Solicitudes de la API por delante de las órdenes, según la prioridad | `tests/unit/queue-priority.spec.ts:5` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
