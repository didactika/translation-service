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
| Requester | actor | Lee una solicitud o una página de solicitudes. |
| Translations API | boundary | Comprueba la credencial, el permiso y la consulta. |
| Request reader | control | Aplica la visibilidad, los filtros y la paginación por número o por cursor. |
| Request views | control | Convierte una solicitud y sus destinos en lo que muestra la API, `review` incluido. |
| Request, Target | entity | La solicitud guardada y sus idiomas. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 5 |
| A1: `translations:read_all` | 3 sin el filtro del propietario |
| A2: review | 5 muestra el `review` de cada destino |
| E1-E4 | 1, 2 o 3 rechazan |

## Notas

Una lista leída por cursor nunca se cuenta, así que una lista larga cuesta lo mismo en cada página.
