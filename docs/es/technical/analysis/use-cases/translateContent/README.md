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
| Plan runner | control | Pide al motor sus rutas y planifica cada idioma en bloques. |
| Content units | control | Descompone el contenido en piezas en su idioma y vuelve a poner las traducciones. |
| Block runner | control | Envía un bloque al motor; guarda una respuesta con una traducción por elemento y las posiciones señaladas como rotas; vuelve a pedir una respuesta que no puede guardar. |
| Engine outcomes | control | Decide si una llamada fallida espera, reintenta o hace fallar el idioma. |
| Translation engine | boundary | Traduce los elementos de un bloque con la ruta de su par. |
| Broken check | control | Encuentra las traducciones que parecen rotas, las vuelve a traducir prohibiendo la repetición, deja vacías las que siguen rotas y las nombra; hace fallar la llamada cuando todos los textos están rotos. |
| Assembly runner | control | Vuelve a montar un idioma, convierte las posiciones rotas en su `review`, guarda su resultado y lo publica. |
| Request ledger | control | Cambia el estado de la solicitud y de sus idiomas, y cierra la solicitud cuando termina su último idioma. |
| Request, Target, Block, Result | entity | Lo que se guarda en cada paso; `Block.broken` y `Target.review` guardan las piezas pendientes de revisión. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 15 |
| A1: sin ruta | 4 hace fallar el destino |
| A2: nada que traducir | 5 encola el montaje de inmediato |
| A3: unas pocas rotas | 9 las deja vacías y las nombra; 10 las anota en el bloque |
| A4: review | 12 las convierte en `review` |
| A5-A7: motor lleno, ausente o fallando | 3 u 8 responden un error; 8a decide |
| A8, E3: respuesta no guardada | 10 la rechaza; el bloque vuelve a pedirla y después hace fallar el idioma |
| E2: todos los textos rotos | 9 hace fallar la llamada; el idioma falla |
| E1, E4-E6 | el registro hace fallar la solicitud o el idioma |

## Notas

Cada ejecutor bloquea la solicitud antes de cambiarla, así que un trabajo que llega cuando su solicitud o su idioma ya terminaron no hace nada y se salta con su motivo. Unas pocas piezas rotas nunca hacen fallar un idioma: el bloque guarda sus posiciones y el montaje las enumera.
