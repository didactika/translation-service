---
id: UC-009
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Operar el servicio — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | **Análisis** | [Diseño](../../../design/use-cases/operateService/README.md) | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/operateService/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Operator | actor | Lee la salud, las cifras y los contadores; atiende las alertas. |
| Operations API, Routes API | boundary | Salud, cola, métricas y capacidad del motor. |
| Translation engine | boundary | Sus propios contadores en `/metrics`, entre ellos las traducciones rotas. |
| Operations reader | control | Calcula las cifras a partir de la cola, las llamadas al motor y las métricas del bus. |
| Worker, Retention runner | control | Ejecutan la retención cuando no hay trabajo, y hacen fallar aquello a lo que pertenece un trabajo fallido. |
| Request ledger, Event outbox | control | Hacen fallar el idioma o la solicitud de un trabajo fallido y guardan `notification_generated`. |
| Job, Request, Result, Message | entity | Lo que se cuenta, se borra o se comunica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 7 |
| A1: un trabajo FAILED | 8, 9, 10 |
| A2: orden que no se puede entregar | 10 desde el publisher |
| E1-E4 | 1 o 4 rechazados |

## Notas

La retención se ejecuta como trabajos normales de la cola, así que comparte workers, reservas e intentos con el resto del trabajo.
