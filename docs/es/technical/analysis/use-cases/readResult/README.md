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
| Requester | actor | Pide el resultado de un idioma en un formato. |
| Translations API | boundary | Comprueba la credencial, el permiso y la consulta; devuelve el contenido con su tipo de contenido. |
| Request reader | control | Comprueba la visibilidad, el estado del idioma y la caducidad de su resultado. |
| Request views | control | Escribe el resultado JSON, con `review`. |
| Timed text formats | control | Escribe WebVTT, SubRip y texto para los segmentos. |
| Request, Target, Result | entity | La solicitud, su idioma con su `review` y su contenido guardado. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal, A4 | 1 a 6 |
| A1-A3 | 1 a 5, y después 7 o el contenido tal cual |
| E3-E7 | 3 o 4 rechazan |
| E8 | 7 rechaza para un documento o para textos |

## Notas

La huella se calcula sobre el JSON canónico del contenido, así que coincide con la de los eventos. `review` solo viaja en el JSON.
