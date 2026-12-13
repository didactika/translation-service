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
| Routes API | boundary | Responde rutas e idiomas. |
| Engine client | control | Llama al motor. |
| Translation engine | boundary | Conoce su catálogo. |
| Route | entity | Un par, su modelo y su puntuación. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Cada ruta es un solo modelo: el servicio nunca traduce en dos pasos a través de un tercer idioma.
