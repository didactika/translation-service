---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
actor: Requester
package: Immediate
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/translate
requirement: RF-001
includes: 
extends: 
---

# UC-001 Traducir textos cortos al momento

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/translateNow/README.md) | [Diseño](../../../design/use-cases/translateNow/README.md) | [Implementación](../../../implementation/use-cases/translateNow/README.md) | [Pruebas](../../../implementation/use-cases/translateNow/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante |
| Actores secundarios | Ninguno: el motor forma parte del sistema. |
| Paquete | Inmediata |
| Objetivo | Obtener unos pocos textos traducidos en la misma llamada, sin guardar nada. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `POST /v1/translate` |
| Requisito | RF-001 |
| Entidades del dominio | Ruta |

## Contexto

Una aplicación necesita una etiqueta, una frase o una lista corta en otro idioma mientras una persona espera. No quiere una solicitud que seguir: envía los textos y los recibe traducidos, en el mismo orden. La llamada es urgente para el motor: espera un momento al siguiente hueco libre en lugar de rechazarse de inmediato.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Una traducción por texto, en orden y al momento; un rechazo claro cuando el motor no puede atenderla. |
| Persona que espera ante la pantalla | Una respuesta en segundos, nunca una cola. |
| Operador | No se guarda nada ni se registra nada con contenido. |

## Precondiciones

- El solicitante tiene `translations:write` y está dentro de los límites de frecuencia.
- Los textos están dentro de `IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS`.

## Postcondiciones

- Éxito: El solicitante tiene un texto por cada texto enviado, en orden, y la ruta usada (modelo y puntuación). No se guarda nada.
- Fallo: La respuesta explica el motivo; tampoco se guarda nada.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/translate` con `source_language`, `target_language` y `texts`. | Identifica la credencial, comprueba `translations:write` y valida el cuerpo y que no haya consulta. |
| 2 |  | Comprueba el número de textos y de caracteres. |
| 3 |  | Envía los textos al motor en una sola llamada urgente: espera hasta `ENGINE_URGENT_WAIT_MS` un hueco de su proceso, y el motor hasta `ENGINE_URGENT_WAIT_SECONDS` su siguiente hueco libre, por delante de los bloques de las solicitudes. |
| 4 |  | El motor traduce cada texto; una traducción que parece rota se traduce una vez más prohibiendo la repetición. |
| 5 | Recibe `200` con `texts` traducidos, en orden, `route` y `errors`, que nombra cada texto que salió roto (vacío si ninguno). |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 3 | El idioma de origen y el de destino coinciden. | Devuelve los textos tal cual, con la ruta `copy`; no se llama al motor. | Paso 5 |
| A2 | 4 | Un texto sigue pareciendo roto tras el segundo intento. | Ese texto vuelve tal como lo escribió el modelo, y `errors` lo nombra: `{index, code: "translation_broken"}`. No se retiene nada; quien quiera otro intento vuelve a pedirlo. | Paso 5 |
| A3 | 4 | Todos los textos que no están en blanco salen rotos. | Responde `200` igualmente, cada texto tal como lo escribió el modelo y nombrado en `errors`. | Paso 5 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial válida, falta `translations:write` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | El cuerpo no sigue el esquema, o la llamada lleva un parámetro de consulta. | Responde `400 invalid_request`. | Fin |
| E3 | 2 | Los textos superan los límites. | Responde `422 content_too_large`. | Fin |
| E4 | 3 | No se libera ningún hueco dentro de `ENGINE_URGENT_WAIT_MS` o `ENGINE_URGENT_WAIT_SECONDS`. | Responde `503 engine_busy`. | Fin |
| E5 | 3 | El motor no responde. | Responde `503 engine_unavailable`. | Fin |
| E6 | 3 | El par no tiene ruta. | Responde `422 pair_unsupported`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-014 | Una traducción inmediata está limitada por `IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS` y no guarda nada. |
| RN-016 | La ruta del par es la de mejor puntuación. |
| RN-024 | Una repetición que ya está en el original no es una rotura. |
| RN-025 | Un texto que sigue roto vuelve tal como lo escribió el modelo y se nombra en `errors` con su código; la traducción inmediata nunca falla por textos rotos. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `translations:write`. |
| RNF-007 | No se guarda ni se registra nada del contenido. |
| RNF-009 | El cuerpo y las respuestas siguen `docs/api/openapi.yaml`. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal, A1, E3, E4, E6 | Textos traducidos con la ruta; mismo idioma copiado; por encima de los límites, motor ocupado y sin ruta, rechazados; nada guardado | `tests/integration/translations.spec.ts:165` |
| S2 | E1 | `401` sin credencial y `403` sin el permiso | `tests/integration/api-edges.spec.ts:194` |
| S3 | E2 | Cuerpos fuera del esquema y parámetros de consulta rechazados con `400` | `tests/integration/api-edges.spec.ts:60`, `tests/integration/api-edges.spec.ts:128` |
| S4 | Paso 3 | Las llamadas de la API son urgentes y nunca se reparten entre las réplicas del worker | `tests/integration/engine-answers.spec.ts:239` |
| S5 | Paso 3 | Una llamada urgente espera al siguiente hueco libre antes que nadie; desiste cuando no se libera ninguno a tiempo | `engine/tests/test_admission.py:19`, `engine/tests/test_admission.py:50` |
| S6 | A2 | Un texto que sigue roto vuelve tal como lo escribió el modelo, nombrado en `errors` | `tests/integration/translations.spec.ts:186`, `engine/tests/test_server.py:129` |
| S7 | A3 | Todos los textos rotos: `200`, cada uno nombrado en `errors` | `tests/integration/translations.spec.ts:186`, `engine/tests/test_server.py:138` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
