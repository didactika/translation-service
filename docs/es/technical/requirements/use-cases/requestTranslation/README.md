---
id: UC-002
name: requestTranslation
title: Pedir una traducción
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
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
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Traducir textos sueltos, segmentos con tiempos o un documento entero a uno o varios idiomas. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-002 |
| Entidades del dominio | Request, Content, Target, Job |

## Contexto

Una aplicación tiene segmentos con tiempos, un documento o muchos textos que traducir a varios idiomas. Lo pide una vez, con el idioma principal del contenido y los idiomas de destino, y sigue la solicitud o los eventos.

## Precondiciones

- El solicitante tiene `translations:write`.
- El contenido está dentro de `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` y `MAX_TARGETS`.

## Postcondiciones

- Éxito: Existe una solicitud en `queued`, con un destino por idioma en `pending` y su trabajo de planificación en la cola; o se devuelve la que ya estaba guardada con el mismo `request.uuid`.
- Fallo: No se guarda nada; la respuesta explica el motivo.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/translations` con `source_language`, `target_languages` y `content` (`texts`, `segments` o `document` en `plain`, `markdown` o `html`). | Comprueba el cuerpo y quita los idiomas de destino repetidos. |
| 2 |  | Comprueba los límites del contenido. |
| 3 |  | Guarda la solicitud, un destino por idioma y el trabajo `TRANSLATION_PLAN`, en una sola transacción. |
| 4 | Recibe `201` con la solicitud. | Sigue con [Traducir el contenido](../translateContent/README.md). |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El cuerpo no sigue el esquema o el contenido supera sus límites. | Responde `400` o `422 content_too_large`. | Fin |
| A2 | 3 | El mismo solicitante ya envió este `request.uuid`. | Responde `200` con la solicitud guardada. | Fin |
| A3 | 3 | Otro solicitante usó este `request.uuid`. | Responde `409 request_uuid_taken`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo. |
| RN-002 | Se rechaza el contenido que supera `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` o `MAX_TARGETS`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
