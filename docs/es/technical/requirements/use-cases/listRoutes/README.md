---
id: UC-008
name: listRoutes
title: Consultar las rutas y los idiomas
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/routes, GET /v1/languages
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
| Actor | Solicitante |
| Actores secundarios | Ninguno: el motor forma parte del sistema. |
| Paquete | Catálogo |
| Objetivo | Saber qué pares traduce el servicio, y con qué modelo, antes de pedir. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/routes` o `GET /v1/languages` |
| Requisito | RF-010 |
| Entidades del dominio | Ruta |

## Contexto

Las rutas dependen de los modelos que configuró el operador. Un solicitante las lee para saber si un par se puede traducir y con qué modelo, o lee cada idioma con los idiomas a los que se puede traducir. Ambas cosas se leen del motor en cada llamada.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Saber antes de pedir si un par se traduce, y con qué calidad. |
| Operador | Las listas siguen a los modelos configurados, sin nada que mantener sincronizado a mano. |

## Precondiciones

- El solicitante tiene `translations:read` y está dentro de los límites de frecuencia.

## Postcondiciones

- Éxito: El solicitante tiene las rutas, cada par con su modelo y su puntuación, o cada idioma con sus destinos.
- Fallo: El motor no responde y el servicio lo dice.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/routes`. | Identifica la credencial y comprueba `translations:read` y que no haya consulta. |
| 2 |  | Pide al motor sus rutas: para cada par, la ruta con mejor puntuación. |
| 3 | Recibe `200` con `items`, cada uno con `source`, `target`, `model` y `score`. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | Envía `GET /v1/languages`. | Responde con cada idioma, en orden alfabético, y los idiomas a los que traduce. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial válida, falta `translations:read` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 2 | El motor no responde, o responde un error. | Responde `503 engine_unavailable`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-016 | Los modelos salen de la configuración (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); para cada par gana la ruta con mejor puntuación, y cada ruta es un solo modelo. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas necesitan `translations:read`; al motor solo llega el plano de control, con su token. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal, A1 | Las rutas, los idiomas y la capacidad del motor | `tests/integration/translations.spec.ts:330` |
| S2 | Paso 2 | Un fichero de rutas mezcla modelos y gana la mejor puntuación | `engine/tests/test_catalogue.py:42` |
| S3 | E2 | `503 engine_unavailable` | sin cubrir |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
