---
id: UC-006
name: readResult
title: Leer un resultado traducido
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Leer un resultado traducido — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | **Análisis** | [Diseño](../../../design/use-cases/readResult/README.md) | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/readResult/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translations API | boundary | Devuelve el resultado. |
| Request reader | control | Comprueba el idioma, su estado y su caducidad. |
| Timed-text formats | control | Escribe WebVTT, SubRip y texto. |
| Target, Result | entity | El idioma y su contenido. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La huella de un resultado se calcula sobre su JSON canónico, así que todos los lectores obtienen la misma sea cual sea el orden de las claves.
