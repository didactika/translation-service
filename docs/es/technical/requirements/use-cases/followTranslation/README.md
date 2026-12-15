---
id: UC-005
name: followTranslation
title: Seguir las traducciones
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-005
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
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Saber en qué punto están una solicitud y cada uno de sus idiomas, y encontrar las solicitudes propias. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-005 |
| Entidades del dominio | Request, Target |

## Contexto

Un solicitante que no escucha el bus lee el estado de una solicitud y de cada idioma, o lista sus solicitudes para encontrar una por su `reference`.

## Precondiciones

- El solicitante tiene `translations:read`.

## Postcondiciones

- Éxito: El solicitante ve la solicitud con sus idiomas, o la página pedida.
- Fallo: Una solicitud de otro solicitante responde `404`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/translations/{uuid}`. | Busca la solicitud entre las que el solicitante puede ver. |
| 2 |  | Responde con el estado, el historial y cada idioma de destino con su estado, contadores y fallo. |
| 3 | Envía `GET /v1/translations` con `status`, `reference`, `page` o `cursor`. | Responde con las solicitudes más recientes primero, una página en HAL con sus enlaces, y el cursor siguiente cuando se lee por cursor. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud no existe o es de otro solicitante. | Responde `404`. | Fin |
| A2 | 3 | El cursor no lo escribió el servicio. | Responde `400`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-008 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `translations:read_all`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
