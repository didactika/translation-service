---
id: UC-006
name: readResult
title: Leer un resultado traducido
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-006
includes: 
extends: 
---

# UC-006 Leer un resultado traducido

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/readResult/README.md) | [Diseño](../../../design/use-cases/readResult/README.md) | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Obtener el contenido de un idioma en el formato que se necesita. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-006 |
| Entidades del dominio | Result, Target |

## Contexto

Cada idioma tiene su propio resultado en cuanto termina, aunque otros sigan en curso. Los segmentos se pueden leer como JSON, WebVTT, SubRip o texto; un documento, en su propio formato; los textos, como JSON.

## Precondiciones

- El solicitante tiene `translations:read` y puede ver la solicitud.
- El idioma se pidió y está `done`.

## Postcondiciones

- Éxito: El solicitante tiene el contenido del idioma.
- Fallo: La respuesta dice si el idioma no se pidió, no está listo o ya no se guarda.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/translations/{uuid}/targets/{language}/result` con `format`. | Comprueba la solicitud y el idioma. |
| 2 |  | Lee el resultado y lo escribe en el formato pedido. |
| 3 | Recibe el contenido con su tipo de contenido. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El idioma no se pidió. | Responde `404`. | Fin |
| A2 | 1 | El idioma no ha terminado. | Responde `409 result_not_ready`. | Fin |
| A3 | 1 | El resultado superó `RESULT_RETENTION_HOURS`. | Responde `410 result_expired`. | Fin |
| A4 | 2 | El formato no encaja con el contenido, por ejemplo WebVTT para un documento. | Responde `422 format_unsupported`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Un resultado existe desde que su idioma termina hasta `RESULT_RETENTION_HOURS` después. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
