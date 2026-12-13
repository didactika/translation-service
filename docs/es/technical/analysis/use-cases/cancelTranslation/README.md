---
id: UC-007
name: cancelTranslation
title: Cancelar una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Cancelar una traducción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/cancelTranslation/README.md) | [Implementación](../../../implementation/use-cases/cancelTranslation/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/cancelTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translations API, Order consumer | boundary | Reciben la cancelación. |
| Request ledger | control | El único sitio que cambia el estado de una solicitud o de un idioma. |
| Request, Target, Result | entity | Lo que la cancelación cambia o borra. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Cada ejecutor comprueba el estado en la misma sentencia que lo cambia, así que un bloque que termina mientras se cancela la solicitud no guarda nada.
