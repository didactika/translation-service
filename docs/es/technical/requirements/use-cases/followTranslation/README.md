---
id: UC-005
name: followTranslation
title: Seguir las traducciones
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/translations, GET /v1/translations/:uuid
requirement: RF-005, RF-014
includes: 
extends: 
---

# UC-005 Seguir las traducciones

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/followTranslation/README.md) | [Diseño](../../../design/use-cases/followTranslation/README.md) | [Implementación](../../../implementation/use-cases/followTranslation/README.md) | [Pruebas](../../../implementation/use-cases/followTranslation/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Saber en qué punto están una solicitud y cada uno de sus idiomas, y encontrar las propias solicitudes. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/translations/{uuid}` o `GET /v1/translations` |
| Requisito | RF-005, RF-014 |
| Entidades del dominio | Solicitud, Destino |

## Contexto

Un solicitante que no escucha el bus lee el estado de una solicitud, lo que espera, su historial y cada idioma de destino con su avance, sus recuentos y las piezas pendientes de revisión, o lista sus solicitudes para encontrar una por su `reference`.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Ver cómo avanza cada idioma, por qué ha fallado uno y qué piezas hay que revisar, y encontrar sus solicitudes por `reference`. |
| Otros solicitantes | Sus solicitudes siguen siendo invisibles: una solicitud ajena responde `404`. |
| Operator, con `translations:read_all` | Leer todas las solicitudes, para ayudar a un solicitante. |

## Precondiciones

- El solicitante tiene `translations:read` y está dentro de los límites de frecuencia.

## Postcondiciones

- Éxito: El solicitante ve la solicitud o la página pedida. No cambia nada.
- Fallo: Una solicitud de otro solicitante responde `404`; una consulta que no es válida responde `400`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/translations/{uuid}`. | Identifica la credencial y comprueba `translations:read`, que `uuid` es un uuid y que no hay consulta. |
| 2 |  | Busca la solicitud entre las que el solicitante puede ver, con sus destinos en orden alfabético. |
| 3 | Recibe `200` con la solicitud. | Responde con el estado, `waiting_for`, los idiomas, el tamaño del contenido, el historial, el fallo y cada destino con su estado, los bloques hechos y el total, `copied`, `untranslated`, `review`, las rutas y el fallo. |
| 4 | Envía `GET /v1/translations` con `status`, `reference`, `limit` y `page`. | Valida la consulta y responde con las solicitudes más recientes primero, una página en HAL con `data`, `pagination` y `_links`. |
| 5 | Envía la misma consulta con `cursor` igual al cursor siguiente de una página. | Lee la página siguiente a partir de la posición del cursor, sin contar la lista, y la devuelve con el cursor siguiente mientras haya más. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 2 | El solicitante tiene `translations:read_all`. | Encuentra la solicitud la haya pedido quien la haya pedido; la lista muestra todas las solicitudes. | Paso 3 |
| A2 | 3 | Un idioma terminado dejó piezas rotas. | Su destino las enumera en `review`, `[{index, reason: "broken"}]`; si no, está vacío. | Paso 3 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1, 4 | No hay credencial válida, falta `translations:read` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | `uuid` no es un uuid, o hay un parámetro de consulta. | Responde `400`. | Fin |
| E3 | 2 | La solicitud no existe o es de otro solicitante. | Responde `404 not_found`. | Fin |
| E4 | 4, 5 | Un filtro o un estado desconocido, una página o un límite fuera del contrato, `page` y `cursor` a la vez, o un cursor que no escribió el servicio. | Responde `400 invalid_request`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-008 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `translations:read_all`. |
| RN-023 | `review` enumera las piezas que quedaron rotas, en orden; vacío cuando no quedó nada. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas necesitan `translations:read`. |
| RNF-009 | Las respuestas siguen `docs/api/openapi.yaml`; las listas son páginas HAL. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | La solicitud dice lo que espera; una lista leída por cursor no se cuenta | `tests/integration/request-lifecycle.spec.ts:118` |
| S2 | Pasos 4 y 5, E3, A1 | Listas por estado y por referencia, página a página; cada solicitante solo las suyas | `tests/integration/translations.spec.ts:270` |
| S3 | A2 | `review` de un destino con piezas rotas | `tests/integration/engine-answers.spec.ts:93` |
| S4 | E4 | Páginas, límites, filtros y cursores fuera del contrato, rechazados | `tests/integration/api-edges.spec.ts:145` |
| S5 | Pasos 4 y 5 | La forma HAL en cada página, más allá del final y por cursor | `tests/integration/api-edges.spec.ts:168` |
| S6 | E4 | Cursores escritos y leídos; los ajenos, rechazados | `tests/unit/shared.spec.ts:35` |
| S7 | E2 | Parámetros de consulta que una ruta no admite, rechazados | `tests/integration/api-edges.spec.ts:128` |
| S8 | Todos | Cada operación tal como la describe el contrato | `tests/contract/openapi.spec.ts:51` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
