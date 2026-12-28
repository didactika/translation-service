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
| Operador | actor | Lee la salud, las cifras y los contadores; atiende las alertas. |
| API de operaciones, API de rutas | boundary | Salud, cola, métricas y capacidad del motor. |
| API de métricas del motor | boundary | Sus propios contadores en `/metrics`, entre ellos las traducciones rotas. |
| JobController | control | Calcula las cifras a partir de la cola, las llamadas al motor y las métricas del bus. |
| Worker, Ejecutor de retención | control | Ejecutan la retención cuando no hay trabajo, y hacen fallar aquello a lo que pertenece un trabajo fallido. |
| Registro de solicitudes, Bandeja de salida de eventos | control | Hacen fallar el idioma o la solicitud de un trabajo fallido y guardan `notification_generated`. |
| Job, Request, Result, Message | entity | Lo que se cuenta, se borra o se comunica. |

## Colaboración

### Lo que consulta el operador

![Lo que consulta el operador](./collaboration.svg)

### Lo que hace el worker por su cuenta

![Lo que hace el worker por su cuenta](./collaboration-background.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 4; retención: 1 a 3 de la vista en segundo plano |
| A1: un trabajo FAILED | 4, 5, 6 de la vista en segundo plano |
| A2: orden sin destino | 6 de la vista en segundo plano, desde el publisher |
| A3: crecen las traducciones rotas | 4 |
| E1, E2: base de datos, credencial | 2 responde `503` o rechaza |
| E3: motor ausente | 1b responde `503` |
| E4: sin token del motor | 4 se rechaza |

## Notas

La retención se ejecuta como trabajos normales de la cola, así que comparte workers, reservas e intentos con el resto del trabajo.
