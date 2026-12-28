---
id: UC-006
name: readResult
title: Leer un resultado traducido
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/translations/:uuid/targets/:language/result
requirement: RF-006, RF-014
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
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Obtener el contenido de un idioma en cuanto termina, en el formato necesario, y saber qué piezas hay que revisar. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/translations/{uuid}/targets/{language}/result` |
| Requisito | RF-006, RF-014 |
| Entidades del dominio | Resultado, Destino, Contenido |

## Contexto

Cada idioma se puede leer en cuanto termina, aunque los demás sigan traduciéndose. El JSON da el contenido traducido con su huella y las piezas pendientes de revisión; los segmentos también se pueden leer como WebVTT, SubRip o texto, un documento en su propio formato y los textos sueltos como texto, uno por línea.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Cada idioma al momento, en su formato, con la misma huella que los eventos, y las piezas que hay que revisar antes de publicar. |
| Persona que lee los subtítulos o el documento | Los tiempos y las marcas del original. |
| Otros solicitantes | Sus resultados siguen siendo invisibles. |

## Precondiciones

- El solicitante tiene `translations:read` y puede ver la solicitud.
- El idioma se pidió y está `done`, y su resultado está dentro de `RESULT_RETENTION_HOURS`.

## Postcondiciones

- Éxito: El solicitante tiene el contenido en el formato pedido. No cambia nada.
- Fallo: La respuesta dice que el idioma no se pidió, no está listo, ha fallado o se ha cancelado, o que su resultado ya no se guarda.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/translations/{uuid}/targets/{language}/result` con `format`. | Identifica la credencial y comprueba `translations:read`, el `uuid` y la consulta. |
| 2 |  | Busca la solicitud entre las que el solicitante puede ver y el destino del idioma. |
| 3 |  | Comprueba que el idioma está `done` y que su resultado no ha caducado, según el reloj de la base de datos. |
| 4 |  | Con `format=json`, escribe la solicitud, el destino (idioma, rutas, `copied`, `untranslated`, `review`, número de elementos, huella y tamaño, contenido) y `expires_at`. |
| 5 | Recibe `200` con el contenido y su tipo de contenido. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 4 | Segmentos con `format` `vtt`, `srt` o `text`. | Escribe WebVTT, SubRip o texto plano, con sus tiempos. | Paso 5 |
| A2 | 4 | Un documento con `format=text`. | Da el documento en su propio formato: texto plano, Markdown o HTML. | Paso 5 |
| A3 | 4 | Textos sueltos con `format=text`. | Da los textos uno por línea. | Paso 5 |
| A4 | 4 | El idioma dejó piezas rotas. | `target.review` las enumera en el JSON; los demás formatos solo llevan el contenido. | Paso 5 |
| A5 | 2 | El solicitante tiene `translations:read_all`. | Lee el resultado de cualquier solicitud. | Paso 3 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial válida, falta `translations:read` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | `uuid` no es un uuid, o la consulta no es válida. | Responde `400`. | Fin |
| E3 | 2 | La solicitud no es visible, o el idioma no se pidió. | Responde `404 not_found`. | Fin |
| E4 | 3 | La solicitud o el idioma se cancelaron. | Responde `410 result_canceled`. | Fin |
| E5 | 3 | El idioma ha fallado. | Responde `410 result_failed`. | Fin |
| E6 | 3 | El idioma aún no ha terminado. | Responde `409 result_not_ready`. | Fin |
| E7 | 3 | El resultado ha pasado su `expires_at`, también antes de que lo borrara el trabajo de retención. | Responde `410 result_expired`. | Fin |
| E8 | 4 | El formato no encaja con el contenido: WebVTT o SubRip para un documento o para textos. | Responde `422 format_unsupported`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-005 | Los segmentos conservan sus tiempos; los documentos conservan sus marcas. |
| RN-008 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `translations:read_all`. |
| RN-009 | Un resultado existe desde que su idioma termina hasta `RESULT_RETENTION_HOURS` después. |
| RN-023 | `review` enumera las piezas que quedaron rotas; vacío cuando no quedó nada. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `translations:read`. |
| RNF-007 | Los resultados se borran tras `RESULT_RETENTION_HOURS`. |
| RNF-009 | El JSON sigue `docs/api/openapi.yaml`; su huella es la de los eventos. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Segmentos traducidos, leídos como JSON con sus tiempos | `tests/integration/translations.spec.ts:55` |
| S2 | A1 | Segmentos como WebVTT, SubRip y texto | `tests/integration/translations.spec.ts:91` |
| S3 | A2 | Un documento Markdown en su propio formato | `tests/integration/translations.spec.ts:150` |
| S4 | A4 | `review` en el resultado de un idioma con piezas rotas | `tests/integration/engine-answers.spec.ts:93` |
| S5 | E3, E6, E7 | `409` no listo, `404` idioma no pedido, `410` pasada su retención | `tests/integration/translations.spec.ts:296` |
| S6 | E7 | `410` en cuanto pasa `expires_at`, antes del trabajo de retención | `tests/integration/api-edges.spec.ts:342` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
