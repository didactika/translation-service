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
| Servicio que ordena | actor | Envía `translate_content` y recibe los eventos. |
| Consumidor de órdenes | boundary | Toma las órdenes de la cola del servicio y las anota para el worker. |
| Guardián de mensajes | control | Comprueba la firma. |
| Worker | boundary | Reclama las órdenes anotadas y las aplica por lotes. |
| RequestController | control | Aplica cada orden en su propio punto de guardado; guarda cada solicitud una vez, o una fallida con su evento. |
| Registro de solicitudes | control | Cambia el estado de solicitudes e idiomas y guarda sus eventos. |
| Bandeja de salida de eventos | control | Guarda cada evento en la transacción de su cambio. |
| Emisor de eventos | boundary | Envía al bus los eventos guardados. |
| Request, Job, Message | entity | La solicitud, los trabajos de las órdenes, las órdenes y los eventos. |

## Colaboración

### Anotación y aplicación de las órdenes

![Anotación y aplicación de las órdenes](./collaboration.svg)

### Los eventos

![Los eventos](./collaboration-events.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 7 y después los eventos 1 a 4 |
| A1: entregada otra vez | 2 encuentra el id del mensaje |
| A2: `request.uuid` conocido | 7 no crea nada |
| A3, A4, A6: partes, revisión, nadie escucha | eventos 4 |
| A5: cancelada | eventos 1 |
| E1, E2: firma, esquema | 3 o 4 confirman y paran |
| E3, E5: contenido no admisible | 7 la guarda fallida |
| E4: sin anotar | 4 falla |
| E6, E7: falla una orden | 6 la deshace sola; sin intentos falla |

## Notas

La orden se confirma en cuanto queda anotada para el worker. Los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde, y un evento nunca anuncia un cambio que se deshizo.
