---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancelar una traducción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/cancelTranslation/README.md) | [Implementación](../../../implementation/use-cases/cancelTranslation/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/cancelTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Solicitante, Servicio que ordena | actor | Cancelan por HTTP o por orden. |
| API de traducciones, Consumidor de órdenes | boundary | Reciben la cancelación. |
| RequestController | control | Comprueba que la solicitud la pidió quien llama, o aplica primero las cancelaciones de un lote; guarda como cancelada una solicitud que aún no conoce. |
| Registro de solicitudes | control | Bloquea la solicitud, la cancela mientras está en curso y cierra su trabajo. |
| Request, Target, Block, Result, Job, Message | entity | Lo que la cancelación cambia, borra o comunica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 9 |
| A1: por orden | 1b, 2b y después 3 a 9 |
| A2: ya terminada | 4 no cambia nada |
| A3: antes que su orden | 4b la crea cancelada; 9 |
| A4: varias a la vez | una gana en 3 |
| E1, E2, E3: credencial, uuid, ajena | 1 o 2 rechazados |
| E4: orden ilegible | 2b se confirma |

## Notas

La fila de la solicitud se bloquea antes que nada, así que una cancelación y el final de un idioma nunca ganan los dos.
