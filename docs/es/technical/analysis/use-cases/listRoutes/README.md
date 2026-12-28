---
id: UC-008
name: listRoutes
title: Consultar las rutas y los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Consultar las rutas y los idiomas — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listRoutes/README.md) | **Análisis** | [Diseño](../../../design/use-cases/listRoutes/README.md) | [Implementación](../../../implementation/use-cases/listRoutes/README.md) | [Pruebas](../../../implementation/use-cases/listRoutes/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/listRoutes/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Solicitante | actor | Pide las rutas o los idiomas. |
| API de rutas | boundary | Comprueba la credencial y el permiso; responde con la lista. |
| RouteController | control | Llama al motor y avisa cuando no responde. |
| Motor de traducción | boundary | Conoce sus rutas. |
| Route | entity | Un par con su modelo y su puntuación. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 5 |
| A1: idiomas | 5 |
| E1: credencial, permiso, límite | 1 rechazado |
| E2: motor ausente | 3 falla; 5 responde `503 engine_unavailable` |

## Notas

Las listas se leen del motor en cada llamada, así que siempre coinciden con los modelos que ejecuta.
