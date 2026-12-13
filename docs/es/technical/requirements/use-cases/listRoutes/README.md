---
id: UC-008
name: listRoutes
title: Consultar las rutas y los idiomas
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
requirement: RF-010
includes: 
extends: 
---

# UC-008 Consultar las rutas y los idiomas

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/listRoutes/README.md) | [Diseño](../../../design/use-cases/listRoutes/README.md) | [Implementación](../../../implementation/use-cases/listRoutes/README.md) | [Pruebas](../../../implementation/use-cases/listRoutes/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Catalogue |
| Objetivo | Saber qué pares de idiomas traduce el servicio y con qué modelo. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Requisito | RF-010 |
| Entidades del dominio | Route, Model |

## Contexto

Los pares dependen de los modelos que configuró el operador. Un solicitante lee las rutas, cada par con su modelo y su puntuación, o los idiomas con los destinos a los que llega cada uno.

## Precondiciones

- El solicitante tiene `translations:read`.

## Postcondiciones

- Éxito: El solicitante tiene las rutas o los idiomas.
- Fallo: El motor no responde y el servicio lo dice.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/routes` o `GET /v1/languages`. | Pide al motor sus rutas. |
| 2 | Recibe los pares con modelo y puntuación, o cada idioma con sus destinos. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El motor no responde. | Responde `503 engine_unavailable`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-016 | Para cada par gana la ruta con mejor puntuación; los modelos salen de la configuración. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
