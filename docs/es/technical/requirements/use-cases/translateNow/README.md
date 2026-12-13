---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
actor: Requester
package: Immediate
status: draft
origin: code
sourceOfTruth: code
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
| Actor | Requester |
| Paquete | Immediate |
| Objetivo | Obtener unos pocos textos traducidos en la misma llamada, sin guardar nada. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-001 |
| Entidades del dominio | Route |

## Contexto

Una aplicación necesita una etiqueta, una frase o una lista corta en otro idioma mientras una persona espera. No quiere una solicitud que seguir: envía los textos y los recibe traducidos.

## Precondiciones

- El solicitante tiene `translations:write`.
- Los textos están dentro de `IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS`.

## Postcondiciones

- Éxito: El solicitante tiene una traducción por texto y la ruta usada. No se guarda nada.
- Fallo: La respuesta explica el motivo; tampoco se guarda nada.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/translate` con `source_language`, `target_language` y `texts`. | Comprueba los límites. |
| 2 |  | Envía los textos al motor en una sola llamada; si el idioma de origen y el de destino coinciden, los devuelve tal cual. |
| 3 | Recibe los textos traducidos y la ruta (modelo y puntuación). |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | Los textos superan los límites. | Responde `422 content_too_large`. | Fin |
| A2 | 2 | El motor está lleno o no responde. | Responde `503 engine_busy` o `503 engine_unavailable`; no espera. | Fin |
| A3 | 2 | El par no tiene ruta o el texto no se puede traducir. | Responde `422 pair_unsupported` o `422 translation_broken`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-014 | Una traducción inmediata está limitada por `IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS` y no guarda nada. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
