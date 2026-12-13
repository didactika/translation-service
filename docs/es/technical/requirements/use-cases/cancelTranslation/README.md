---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
actor: Requester, Ordering service
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-009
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
| Actor | Requester, Ordering service |
| Paquete | Requests |
| Objetivo | Detener una solicitud y borrar su contenido y sus resultados. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-009 |
| Entidades del dominio | Request, Target, Block, Result |

## Contexto

Un solicitante ya no necesita la traducción, o un servicio retira su orden. La cancelación detiene lo que no ha empezado y borra el contenido, los bloques y todos los resultados de la solicitud.

## Precondiciones

- Por HTTP, el solicitante tiene `translations:write` y puede ver la solicitud.
- Por el bus, `cancel_translation` lleva `request.uuid`.

## Postcondiciones

- Éxito: La solicitud queda `canceled`, sus idiomas abiertos se cancelan, su contenido, bloques y resultados se borran y se publica `translation_canceled`.
- Fallo: Una solicitud ya cancelada se queda como está.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `DELETE /v1/translations/{uuid}` o la orden `cancel_translation`. | Pasa la solicitud a `canceled` sea cual sea su estado, salvo que ya lo estuviera. |
| 2 |  | Cancela los idiomas abiertos y borra contenido, bloques y resultados, en la misma transacción. |
| 3 | Recibe `202` con la solicitud, o `translation_canceled`. | Los trabajos que siguen en la cola encuentran la solicitud cancelada y se omiten. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud ya está cancelada. | Responde con la solicitud tal como está. | Fin |
| A2 | 1 | `cancel_translation` llega antes que su `translate_content`. | Guarda la solicitud como cancelada; la orden, cuando llega, no crea trabajo. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-010 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
