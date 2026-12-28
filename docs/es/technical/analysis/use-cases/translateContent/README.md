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
| Worker | boundary | Toma los trabajos de la cola y envía cada tipo a su ejecutor; reparte los huecos entre las solicitudes. |
| Ejecutor de planificación | control | Pide al motor sus rutas y planifica cada idioma en bloques. |
| Unidades de contenido | control | Descompone el contenido en piezas en su idioma y vuelve a poner las traducciones. |
| Ejecutor de bloques | control | Envía un bloque al motor; guarda una respuesta con una traducción por elemento y las posiciones señaladas como rotas; vuelve a pedir una respuesta que no puede guardar. |
| Resultados del motor | control | Decide si una llamada fallida espera, reintenta o hace fallar el idioma. |
| Motor de traducción | boundary | Traduce los elementos de un bloque con la ruta de su par. |
| Detector de traducciones rotas | control | Encuentra las traducciones que parecen rotas, las vuelve a traducir prohibiendo la repetición, deja vacías las que siguen rotas y las nombra; hace fallar la llamada cuando todos los textos están rotos. |
| ResultController | control | Vuelve a montar un idioma, convierte las posiciones rotas en su `review`, guarda su resultado y lo publica. |
| Registro de solicitudes | control | Cambia el estado de la solicitud y de sus idiomas, y cierra la solicitud cuando termina su último idioma. |
| Request, Target, Block, Result | entity | Lo que se guarda en cada paso; `Block.broken` y `Target.review` guardan las piezas pendientes de revisión. |

## Colaboración

### La planificación

![La planificación](./collaboration.svg)

### Los bloques

![Los bloques](./collaboration-blocks.svg)

### El ensamblado

![El ensamblado](./collaboration-assembly.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | planificación 1 a 5, bloques 1 a 6, ensamblado 1 a 6 |
| A1, A2: sin ruta, nada que traducir | planificación 4 |
| A3, A4: elementos rotos, revisión | bloques 5 y después ensamblado 2 |
| A5, A6, A7: motor lleno, ausente, que falla | planificación 3 o bloques 4 deciden |
| A8: respuesta no conservada; A9: solicitud terminada | bloques 6; bloques 1 omite el trabajo |
| E1: rutas rechazadas | planificación 3 |
| E2, E3, E4: falla el idioma | bloques 4, 5 o 6 |
| E5, E6: el resultado | ensamblado 2 o 3 |

## Notas

Cada ejecutor bloquea la solicitud antes de cambiarla, así que un trabajo que llega cuando su solicitud o su idioma ya terminaron no hace nada y se salta con su motivo. Unas pocas piezas rotas nunca hacen fallar un idioma: el bloque guarda sus posiciones y el montaje las enumera.
