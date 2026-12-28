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
| Solicitante | actor | Pide el resultado de un idioma en un formato. |
| API de traducciones | boundary | Comprueba la credencial, el permiso y la consulta; devuelve el contenido con su tipo de contenido. |
| RequestController | control | Comprueba la visibilidad, el estado del idioma y la caducidad de su resultado. |
| Vistas de la solicitud | control | Escribe el resultado JSON, con `review`. |
| Formatos de texto con tiempos | control | Escribe WebVTT, SubRip y texto para los segmentos. |
| Request, Target, Result | entity | La solicitud, su idioma con su `review` y su contenido guardado. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 6 |
| A1, A2, A3: subtítulos o texto | 1 a 5 y después 7 o el contenido tal cual |
| A4: revisión | 6 |
| A5: `translations:read_all` | 3 encuentra cualquier solicitud |
| E1, E2: credencial, consulta | 2 rechazado |
| E3: no visible o no pedido | 3 o 4 responden `404` |
| E4, E5, E6: cancelado, fallido, sin terminar | 4 rechaza |
| E7: pasada su retención | 5 no encuentra resultado vigente; `410` |
| E8: formato que no encaja | 7 rechaza; `422` |

## Notas

La huella se calcula sobre el JSON canónico del contenido, así que coincide con la de los eventos. `review` solo viaja en el JSON.
