---
id: UC-004
name: translateContent
title: Traducir el contenido
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Traducir el contenido — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateContent/README.md) | **Análisis** | [Diseño](../../../design/use-cases/translateContent/README.md) | [Implementación](../../../implementation/use-cases/translateContent/README.md) | [Pruebas](../../../implementation/use-cases/translateContent/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/translateContent/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Worker | boundary | Toma los trabajos de la cola. |
| Plan runner, Content units, Block planner | control | Convierten el contenido en piezas y bloques por idioma. |
| Block runner | control | Hace traducir un bloque. |
| Assembly runner | control | Reconstruye el contenido de un idioma. |
| Request ledger | control | Hace fallar o cierra destinos y solicitudes. |
| Translation engine | boundary | Traduce con la ruta de cada par. |
| Target, Block, Result | entity | Lo que se guarda en cada paso. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Un bloque guarda las posiciones de sus piezas en el contenido, no su texto. El motor vuelve a traducir lo que parece roto (bucles, restos) y solo rechaza con `translation_broken` cuando no consigue una traducción utilizable.
