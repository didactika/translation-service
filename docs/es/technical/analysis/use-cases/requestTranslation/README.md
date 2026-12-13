---
id: UC-002
name: requestTranslation
title: Pedir una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una traducción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/requestTranslation/README.md) | [Implementación](../../../implementation/use-cases/requestTranslation/README.md) | [Pruebas](../../../implementation/use-cases/requestTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/requestTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translations API | boundary | Recibe la solicitud. |
| Request intake | control | Comprueba los límites, aplica la idempotencia y guarda. |
| Request, Target, Job | entity | La solicitud, una entrada por idioma y el trabajo de planificación. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Cada pieza del contenido puede llevar su propio `language`; la que no lo lleva está en el idioma principal. Eso es lo que permite traducir bien un texto con un pasaje en otro idioma.
