---
id: UC-005
name: followTranslation
title: Seguir las traducciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Seguir las traducciones — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/followTranslation/README.md) | [Implementación](../../../implementation/use-cases/followTranslation/README.md) | [Pruebas](../../../implementation/use-cases/followTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/followTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translations API | boundary | Lee una solicitud o una página. |
| Request reader | control | Aplica la visibilidad y la paginación. |
| Request views | control | Convierte las filas guardadas en lo que muestra la API. |
| Request, Target | entity | La solicitud guardada y sus idiomas. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

El historial de una solicitud enumera cada estado por el que pasó, con su momento según el reloj de la base de datos.
