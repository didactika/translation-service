---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Traducir textos cortos al momento — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateNow/README.md) | **Análisis** | [Diseño](../../../design/use-cases/translateNow/README.md) | [Implementación](../../../implementation/use-cases/translateNow/README.md) | [Pruebas](../../../implementation/use-cases/translateNow/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/translateNow/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translate API | boundary | Recibe los textos y los devuelve traducidos. |
| Immediate translator | control | Comprueba los límites y llama una vez al motor. |
| Translation engine | boundary | Traduce con la ruta del par. |
| Route | entity | El modelo que atiende el par, con su puntuación. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Es el único caso de uso que llama al motor desde el proceso `api` y el único que no pasa por la cola. El contenido más grande va por [Pedir una traducción](../requestTranslation/README.md).
