---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
actor: Requester, OrderingService
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: DELETE /v1/translations/:uuid, {namespace}.cancel_translation
requirement: RF-009, RF-007
includes: 
extends: 
---

# UC-007 Cancelar una traducción

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/cancelTranslation/README.md) | [Diseño](../../../design/use-cases/cancelTranslation/README.md) | [Implementación](../../../implementation/use-cases/cancelTranslation/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranslation/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante, Servicio que ordena |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Detener una solicitud que aún está en curso y borrar lo que dejó. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `DELETE /v1/translations/{uuid}`, o la orden `<EVENT_NAMESPACE>.cancel_translation` |
| Requisito | RF-009, RF-007 |
| Entidades del dominio | Solicitud, Destino, Bloque, Resultado, Trabajo, Mensaje |

## Contexto

Un solicitante ya no necesita una traducción, o un servicio que ordena retira su orden. La cancelación detiene el trabajo de una solicitud que aún está en curso y borra su contenido, sus bloques y los resultados de los idiomas ya terminados. Una solicitud que ha terminado conserva su estado y sus resultados. En el bus, una cancelación puede llegar incluso antes que su orden, que entonces no crea trabajo.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante, Servicio que ordena | El trabajo se detiene de inmediato; un evento dice que se ha cancelado; una traducción que ya terminó nunca se pierde. |
| Otros solicitantes | Nadie más puede cancelar sus solicitudes, ni siquiera con `translations:read_all`. |
| Operador | No queda atrás ningún trabajo, llamada al motor ni contenido. |

## Precondiciones

- Por HTTP, el solicitante tiene `translations:write` y es quien pidió la solicitud.
- Por el bus, `cancel_translation` lleva `uuid`, `fired_at` y `request.uuid` y pasa las comprobaciones de [Pedir una traducción por el bus](../orderTranslation/README.md).

## Postcondiciones

- Éxito: La solicitud queda `canceled` con el paso en su historial; sus idiomas abiertos quedan `canceled`, sus bloques abiertos `canceled` y sus textos borrados, sus trabajos en cola (la planificación incluida) retirados, sus llamadas al motor cerradas, su contenido y sus resultados borrados, y se publica `translation_canceled`, todo en una sola transacción.
- Fallo: Una solicitud que ya terminó se queda como está, con sus resultados, y no se publica nada.
- Garantía mínima: una cancelación y el final de un idioma nunca ganan los dos; la respuesta de un bloque que estaba en curso se descarta.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `DELETE /v1/translations/{uuid}`. | Identifica la credencial y comprueba `translations:write`, el `uuid` y que no haya consulta. |
| 2 |  | Busca la solicitud y comprueba que la pidió quien llama. |
| 3 |  | Bloquea la solicitud y la pasa a `canceled` solo si está `queued`, `planning` o `translating`, borrando su contenido. |
| 4 |  | En la misma transacción cancela sus idiomas y bloques abiertos, borra los textos de los bloques, cierra las llamadas abiertas al motor, retira sus trabajos en cola, borra sus resultados y guarda `translation_canceled`. |
| 5 |  | Anota `cancel_translation` en el registro de auditoría. |
| 6 | Recibe `202` con la solicitud. | Un bloque que estaba en curso encuentra la solicitud cancelada al guardar y su respuesta se descarta. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El servicio que ordena publica `cancel_translation`. | El worker la aplica con las cancelaciones de su lote, antes de las solicitudes nuevas, y ejecuta los pasos 3 y 4. | Paso 6 |
| A2 | 3 | La solicitud ya ha terminado: completada, completada en parte, fallida o cancelada. | La deja como está, con sus resultados, y no publica nada; por HTTP responde `202` con la solicitud. | Fin |
| A3 | A1 | `cancel_translation` llega antes que su `translate_content`. | Guarda la solicitud `canceled` ("cancelada antes de llegar") y publica `translation_canceled`; la orden, cuando llega, no crea trabajo. | Fin |
| A4 | 1 | La misma solicitud se cancela varias veces a la vez. | Gana una cancelación; las demás la encuentran terminada. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial válida, falta `translations:write` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | `uuid` no es un uuid, o hay un parámetro de consulta. | Responde `400`. | Fin |
| E3 | 2 | La solicitud no existe o es de otro solicitante, también cuando quien llama tiene `translations:read_all`. | Responde `404 not_found` y no cambia nada. | Fin |
| E4 | A1 | La orden no sigue su esquema o su firma no es válida. | Se confirma y se registra; no cambia nada. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-010 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, con `translation_canceled`, y la solicitud no crea trabajo cuando llega. |
| RN-015 | El contenido de una solicitud se borra cuando la solicitud termina. |
| RN-021 | Solo se puede cancelar una solicitud que aún está en curso; una que ha terminado conserva sus resultados. |
| RN-022 | Todo cambio bloquea primero la solicitud. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-003 | El cambio de estado, el cierre del trabajo y el evento son una sola transacción. |
| RNF-005 | Por HTTP la ruta necesita `translations:write` y que la solicitud sea de quien llama. |
| RNF-007 | El contenido y los resultados se borran. |

## Puntos de extensión

Ninguno. Una cancelación puede llegar en cualquier paso de [Traducir el contenido](../translateContent/README.md); ese caso de uso la enumera entre sus puntos de extensión.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Solicitud cancelada, lo que quedaba borrado, bloques sin empezar saltados | `tests/integration/translations.spec.ts:230` |
| S2 | A2 | Una traducción terminada se deja como está, resultados incluidos | `tests/integration/api-edges.spec.ts:328`, `tests/integration/request-lifecycle.spec.ts:69` |
| S3 | A1 y A3 | Cancelada llegue antes la orden que llegue | `tests/integration/orders.spec.ts:126` |
| S4 | A3 | Un solo `translation_canceled` y ningún trabajo pendiente, sea cual sea el orden y el `fired_at` | `tests/integration/order-permutations.spec.ts:40` |
| S5 | A2, por orden | No cambia nada cuando llega una cancelación después de que la traducción terminara | `tests/integration/order-permutations.spec.ts:98` |
| S6 | A4 | Cancelada una sola vez; todos los trabajos en cola retirados, la planificación incluida | `tests/integration/api-edges.spec.ts:289` |
| S7 | Paso 6 | Se descarta la respuesta de un bloque que se estaba traduciendo | `tests/integration/api-edges.spec.ts:302` |
| S8 | E3 | Se rechaza la cancelación de una solicitud ajena, también con `read_all` | `tests/integration/api-edges.spec.ts:252` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
