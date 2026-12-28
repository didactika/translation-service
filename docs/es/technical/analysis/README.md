---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Análisis

## Clases de análisis

![Clases de análisis](./class-diagram.svg)

![Clases de análisis: órdenes y eventos](./class-diagram-messaging.svg)

![Clases de análisis: traducción](./class-diagram-translation.svg)

![Clases de análisis: operaciones](./class-diagram-operations.svg)

Estereotipos: `<<boundary>>` interfaz, `<<control>>` coordinación, `<<entity>>` información del dominio.

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| API de traducciones, API de traducción inmediata, API de rutas, API de operaciones, API de contratos | boundary | Las rutas HTTP con las que trabajan solicitantes y operadores. |
| Consumidor de órdenes, Emisor de eventos | boundary | Toman las órdenes del bus y le envían los eventos. |
| Worker | boundary | Toma los trabajos de la cola y entrega cada uno a su ejecutor. |
| Motor de traducción | boundary | El proceso aparte que ejecuta los modelos. |
| CreateKeysCommand | boundary | Crea claves y las imprime. |
| RequestController | control | Valida una solicitud, comprueba sus límites, aplica la idempotencia y la guarda con sus destinos y su planificación. |
| TranslateNowController | control | Traduce textos cortos en una llamada al motor, sin guardarlos. |
| RequestController | control | Muestra una solicitud, una página de solicitudes o un resultado a quien puede verlos. |
| RouteController, CredentialController, ReadContractsController | control | Listan las rutas, crean las claves y sirven los contratos. |
| MessageKeys | control | Crea los pares de firma y de cifrado de las claves de eventos. |
| Registro de solicitudes | control | El único sitio que cambia el estado de una solicitud o de un idioma, con su historial y su evento. |
| Guardián de mensajes | control | Comprueba las firmas de las órdenes. |
| Ejecutor de planificación, Ejecutor de bloques, ResultController | control | Llevan cada idioma de una solicitud desde su planificación hasta su resultado; el ejecutor de bloques solo guarda una respuesta con una traducción por elemento y anota las posiciones que el motor señala como rotas. |
| Unidades de contenido | control | Descompone un contenido en piezas en su idioma y vuelve a poner las traducciones en un contenido del mismo tipo. |
| Resultados del motor | control | Deciden si una llamada fallida al motor significa esperar, reintentar o hacer fallar el idioma. |
| Detector de traducciones rotas | control | Dentro del motor, encuentra las traducciones que parecen rotas, las hace traducir otra vez prohibiendo la repetición y deja vacías las que siguen rotas, dando sus posiciones. |
| Bandeja de salida de eventos | control | Guarda cada evento en la transacción de su cambio. |
| JobController, Ejecutor de retención | control | Calculan las cifras del servicio y borran lo que superó su retención. |
| Request, Target, Block, Result, Job, Message | entity | La información guardada; `Target.review` y `Block.broken` guardan las piezas pendientes de revisión. |

## Realizaciones de los casos de uso

| ID | Caso de uso | Colaboración |
| --- | --- | --- |
| UC-001 | [Traducir textos cortos al momento](./use-cases/translateNow/README.md) | [colaboración](./use-cases/translateNow/collaboration.svg) |
| UC-002 | [Pedir una traducción](./use-cases/requestTranslation/README.md) | [colaboración](./use-cases/requestTranslation/collaboration.svg) |
| UC-003 | [Pedir una traducción por el bus](./use-cases/orderTranslation/README.md) | [colaboración](./use-cases/orderTranslation/collaboration.svg), [los eventos](./use-cases/orderTranslation/collaboration-events.svg) |
| UC-004 | [Traducir el contenido](./use-cases/translateContent/README.md) | [colaboración](./use-cases/translateContent/collaboration.svg), [los bloques](./use-cases/translateContent/collaboration-blocks.svg), [el ensamblado](./use-cases/translateContent/collaboration-assembly.svg) |
| UC-005 | [Seguir las traducciones](./use-cases/followTranslation/README.md) | [colaboración](./use-cases/followTranslation/collaboration.svg) |
| UC-006 | [Leer un resultado traducido](./use-cases/readResult/README.md) | [colaboración](./use-cases/readResult/collaboration.svg) |
| UC-007 | [Cancelar una traducción](./use-cases/cancelTranslation/README.md) | [colaboración](./use-cases/cancelTranslation/collaboration.svg) |
| UC-008 | [Consultar las rutas y los idiomas](./use-cases/listRoutes/README.md) | [colaboración](./use-cases/listRoutes/collaboration.svg) |
| UC-009 | [Operar el servicio](./use-cases/operateService/README.md) | [colaboración](./use-cases/operateService/collaboration.svg), [en segundo plano](./use-cases/operateService/collaboration-background.svg) |
| UC-010 | [Crear claves](./use-cases/createKeys/README.md) | [colaboración](./use-cases/createKeys/collaboration.svg) |
| UC-011 | [Leer los contratos](./use-cases/readContracts/README.md) | [colaboración](./use-cases/readContracts/collaboration.svg) |
