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
| Order consumer | boundary | Toma las órdenes de la cola del servicio. |
| Message guard | control | Comprueba la firma. |
| Request intake | control | Guarda la solicitud una sola vez. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Event relay | boundary | Envía al bus los eventos guardados. |
| Request, Message | entity | La solicitud y los mensajes que guarda la librería de mensajería. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La orden se confirma en cuanto su efecto está guardado; los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde.
