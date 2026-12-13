---
title: Documentación técnica
summary: Índice de la documentación de diseño del servicio, para qué sirve, qué hace, cómo está construido y por qué, organizado según las disciplinas del Proceso Unificado de Rational.
order: 10
---

# Documentación técnica

Esta parte de la documentación es para quien mantiene o amplía el servicio. Sigue las disciplinas del Proceso Unificado de Rational, una forma de organizar la documentación de un sistema según lo que debe hacer (requisitos), cómo está construido (diseño) y dónde reside cada requisito en el código (implementación).

Las demás secciones explican cómo usar y operar el servicio. Esta explica por qué es como es.

## Requisitos

| Documento | Qué responde |
|---|---|
| [Visión](./requirements/vision.md) | Qué problema resuelve el servicio, para quién, y qué deja fuera de forma deliberada |
| [Casos de uso](./requirements/use-cases.md) | Quién lo usa y para qué, con las reglas que rigen cada caso |

## Diseño

| Documento | Qué responde |
|---|---|
| [Arquitectura](./design/architecture.md) | Los procesos, los módulos, el motor, la vida de una solicitud y lo que ocurre cuando falla una parte |
| [Datos](./design/data.md) | Los esquemas y las tablas, qué guarda cada uno y durante cuánto tiempo |
| [Decisiones](./design/decisions.md) | Las decisiones tomadas, las alternativas y por qué |

## Implementación

| Documento | Qué responde |
|---|---|
| [Trazabilidad](./implementation/traceability.md) | De cada requisito al código y a las pruebas que lo cubren |

## Convenciones

- Los diagramas están escritos en PlantUML. Cada uno es un archivo `.puml` situado junto a la página que lo muestra.
- Los casos de uso se numeran de `UC-1` a `UC-7`, las reglas que los rigen de `BR-1` a `BR-13` y las decisiones de `DEC-1` a `DEC-16`. Los mismos identificadores se usan en todos los documentos de esta parte.
- Los nombres de archivo se dan desde `src/` para el plano de control, desde `engine/` para el motor de traducción y desde `tests/` para las pruebas.
