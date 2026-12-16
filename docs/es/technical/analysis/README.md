---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Análisis

## Clases de análisis

![Clases de análisis](./class-diagram.svg)

Estereotipos: `<<boundary>>` interfaz, `<<control>>` coordinación, `<<entity>>` información del dominio.

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Translations API, Translate API, Routes API, Operations API, Contracts API | boundary | Las rutas HTTP con las que trabajan solicitantes y operadores. |
| Order consumer, Event relay | boundary | Toman las órdenes del bus y le envían los eventos. |
| Worker | boundary | Toma los trabajos de la cola y entrega cada uno a su ejecutor. |
| Translation engine | boundary | El proceso aparte que ejecuta los modelos. |
| keys command | boundary | Crea claves y las imprime. |
| Request intake | control | Valida una solicitud, comprueba sus límites, aplica la idempotencia y la guarda con sus destinos y su planificación. |
| Immediate translator | control | Traduce textos cortos en una llamada al motor, sin guardarlos. |
| Request reader | control | Muestra una solicitud, una página de solicitudes o un resultado a quien puede verlos. |
| Request ledger | control | El único sitio que cambia el estado de una solicitud o de un idioma, con su historial y su evento. |
| Message guard | control | Comprueba las firmas de las órdenes. |
| Plan runner, Block runner, Assembly runner | control | Llevan cada idioma de una solicitud desde su planificación hasta su resultado; el ejecutor de bloques solo guarda una respuesta con una traducción por elemento y anota las posiciones que el motor señala como rotas. |
| Content units | control | Descompone un contenido en piezas en su idioma y vuelve a poner las traducciones en un contenido del mismo tipo. |
| Engine outcomes | control | Deciden si una llamada fallida al motor significa esperar, reintentar o hacer fallar el idioma. |
| Broken check | control | Dentro del motor, encuentra las traducciones que parecen rotas, las hace traducir otra vez prohibiendo la repetición y deja vacías las que siguen rotas, dando sus posiciones. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Operations reader, Retention runner | control | Calculan las cifras del servicio y borran lo que superó su retención. |
| Request, Target, Block, Result, Job, Message | entity | La información guardada; `Target.review` y `Block.broken` guardan las piezas pendientes de revisión. |

## Realizaciones de los casos de uso

| ID | Caso de uso | Colaboración |
| --- | --- | --- |
| UC-001 | [Traducir textos cortos al momento](./use-cases/translateNow/README.md) | [colaboración](./use-cases/translateNow/collaboration.svg) |
| UC-002 | [Pedir una traducción](./use-cases/requestTranslation/README.md) | [colaboración](./use-cases/requestTranslation/collaboration.svg) |
| UC-003 | [Pedir una traducción por el bus](./use-cases/orderTranslation/README.md) | [colaboración](./use-cases/orderTranslation/collaboration.svg) |
| UC-004 | [Traducir el contenido](./use-cases/translateContent/README.md) | [colaboración](./use-cases/translateContent/collaboration.svg) |
| UC-005 | [Seguir las traducciones](./use-cases/followTranslation/README.md) | [colaboración](./use-cases/followTranslation/collaboration.svg) |
| UC-006 | [Leer un resultado traducido](./use-cases/readResult/README.md) | [colaboración](./use-cases/readResult/collaboration.svg) |
| UC-007 | [Cancelar una traducción](./use-cases/cancelTranslation/README.md) | [colaboración](./use-cases/cancelTranslation/collaboration.svg) |
| UC-008 | [Consultar las rutas y los idiomas](./use-cases/listRoutes/README.md) | [colaboración](./use-cases/listRoutes/collaboration.svg) |
| UC-009 | [Operar el servicio](./use-cases/operateService/README.md) | [colaboración](./use-cases/operateService/collaboration.svg) |
| UC-010 | [Crear claves](./use-cases/createKeys/README.md) | [colaboración](./use-cases/createKeys/collaboration.svg) |
| UC-011 | [Leer los contratos](./use-cases/readContracts/README.md) | [colaboración](./use-cases/readContracts/collaboration.svg) |
