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
| Requester, Ordering service | actor | Cancelan por HTTP o por orden. |
| Translations API, Order consumer | boundary | Reciben la cancelación. |
| Request intake | control | Comprueba que la solicitud la pidió quien llama, o aplica primero las cancelaciones de un lote; guarda como cancelada una solicitud que aún no conoce. |
| Request ledger | control | Bloquea la solicitud, la cancela mientras está en curso y cierra su trabajo. |
| Request, Target, Block, Result, Job, Message | entity | Lo que la cancelación cambia, borra o comunica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 4, 5, 6, 7 |
| A1: por orden | 1b, 2b, y después 3 a 7 |
| A2, A4: ya terminada | 3 no cambia nada |
| A3: antes que su orden | 2b crea la solicitud cancelada; 7 |
| E3 | 2 ve que no es suya; `404` |

## Notas

La fila de la solicitud se bloquea antes que nada, así que una cancelación y el final de un idioma nunca ganan los dos.
