---
id: UC-003
name: orderTranslation
title: Pedir una traducción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Pedir una traducción por el bus — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/orderTranslation/README.md) | [Implementación](../../../implementation/use-cases/orderTranslation/README.md) | [Pruebas](../../../implementation/use-cases/orderTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/orderTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Ordering service | actor | Envía `translate_content` y recibe los eventos. |
| Order consumer | boundary | Toma las órdenes de la cola del servicio y las anota para el worker. |
| Message guard | control | Comprueba la firma. |
| Worker | boundary | Reclama las órdenes anotadas y las aplica por lotes. |
| Request intake | control | Aplica cada orden en su propio punto de guardado; guarda cada solicitud una vez, o una fallida con su evento. |
| Request ledger | control | Cambia el estado de solicitudes e idiomas y guarda sus eventos. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Event relay | boundary | Envía al bus los eventos guardados. |
| Request, Job, Message | entity | La solicitud, los trabajos de las órdenes, las órdenes y los eventos. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 10 |
| A1: entregada otra vez | 2 encuentra el id de mensaje |
| A2: `request.uuid` conocido | 7 no crea nada |
| A3-A4: partes y review | 8 a 10 llevan `target.review` en cada parte |
| E1-E2 | 3 o 4 confirma y se detiene |
| E3, E5, E7: solicitud fallida | 7 la guarda fallida; 8 `translation_failed` |
| E6 | 6 deshace solo una orden |

## Notas

La orden se confirma en cuanto queda anotada para el worker. Los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde, y un evento nunca anuncia un cambio que se deshizo.
