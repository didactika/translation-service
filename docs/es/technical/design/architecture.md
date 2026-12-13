---
title: Arquitectura
summary: Los procesos del servicio y cómo se comunican, los módulos del plano de control, las partes del motor de traducción, la vida de una solicitud y lo que ocurre cuando falla una parte.
order: 10
---

# Arquitectura

El servicio tiene dos mitades. El *plano de control*, escrito en TypeScript con NestJS, recibe las solicitudes, mantiene la cola de trabajo y publica los eventos. El *motor de traducción*, escrito en Python, es la única parte que toca los modelos. Las dos se comunican por HTTP, a través de una API interna llamada `engine/v1`, con un token compartido.

## Procesos

El plano de control es una sola imagen que se ejecuta como cuatro procesos. Cada proceso carga solo los módulos que usa y valida solo las variables que lee; el `subscriber` ni siquiera sabe que el motor existe. El motor tiene su propia imagen, y una imagen de migración prepara la base de datos.

![Los procesos del servicio y con qué se comunica cada uno](./architecture-processes.svg)

| Proceso | Punto de entrada | Qué hace | Se comunica con |
|---|---|---|---|
| `api` | `dist/main.api.js` | Atiende la API HTTP: pide, sigue, lee y cancela traducciones; traduce textos cortos al momento; rutas de operación | La base de datos; el motor, para las traducciones inmediatas, las rutas y la capacidad |
| `subscriber` | `dist/main.subscriber.js` | Consume las órdenes del bus de mensajes y las convierte en solicitudes | El bus de mensajes; la base de datos |
| `worker` | `dist/main.worker.js` | Toma trabajos de la cola: planes, bloques, ensamblajes y retención | La base de datos; el motor |
| `publisher` | `dist/main.publisher.js` | Envía al bus de mensajes los eventos guardados en la bandeja de salida | La base de datos; el bus de mensajes |
| `engine` | `python -m translation_engine` | Traduce con el modelo de cada ruta, por lotes, dentro de un presupuesto de memoria | Con nadie: solo responde |

La misma imagen contiene también `keys` (`dist/main.keys.js`), una orden que crea claves de servicio y termina.

Dos términos de la tabla:

- La *bandeja de salida* es una tabla donde un evento se guarda en la misma transacción que el cambio que anuncia. El `publisher` lo envía después, de modo que un evento existe si y solo si se guardó su cambio.
- La *bandeja de entrada* es una tabla donde se registra cada orden al llegar, de modo que una orden entregada dos veces se trata una sola vez.

Cada punto de entrada indica su entorno de ejecución en `RUNTIME_NAME` antes de cargar el árbol de módulos: `app.module.ts` lee ese nombre para decidir qué módulos cargar, y el validador del entorno, para decidir qué variables exigir.

## Módulos del plano de control

| Módulo | Responsabilidad |
|---|---|
| `auth`, `audit` | Claves de servicio y JWT con ámbitos; quién hizo qué, y cada rechazo |
| `requests` | Pedir, cancelar y leer traducciones. `RequestLedger` es el único lugar que mueve una solicitud o un idioma entre estados, cierra las solicitudes y publica sus finales. `ImmediateTranslationService` traduce textos cortos al momento |
| `orders` | El `subscriber`: valida las órdenes y las entrega a `requests` |
| `content` | `ContentUnitsBuilder` convierte cualquier contenido en fragmentos en su idioma y viceversa; `DocumentCodec` descompone y recompone texto plano, Markdown y HTML; `BlockPlanner` corta los fragmentos en bloques de un solo idioma de origen |
| `assembly` | `ContentParts` calcula la huella de los resultados y los corta en partes; `SubtitleFormats` escribe WebVTT, SubRip y texto |
| `engine` | `EngineClient`, el cliente de `engine/v1`: cada llamada registrada, cada error clasificado |
| `translation` | Los ejecutores de `TRANSLATION_PLAN`, `TRANSLATION_BLOCK` y `TRANSLATION_ASSEMBLY`; `EngineOutcomes` decide esperar, reintentar o fallar |
| `events`, `queue`, `worker`, `operations` | Bandeja de salida y `publisher`, la cola de trabajos de PostgreSQL y su `worker`, retención, estado de salud y métricas |
| `extensions` | Módulos de API adicionales indicados en `EXTENSION_MODULES`; el repositorio no incluye ninguno |

| Entorno de ejecución | Módulos |
|---|---|
| `api` | El módulo de la API (`auth`, `audit`, `engine`, `requests`, `operations`, límites de peticiones), más las extensiones |
| `worker` | `events`, `queue`, `translation`, retención |
| `subscriber` | `requests` y el consumidor de órdenes |
| `publisher` | Solo el reenvío de la bandeja de salida |

## El motor de traducción

El motor (`engine/`, Python) es la única parte que toca los modelos. Solo responde al plano de control: todas sus rutas, salvo la de estado de salud, necesitan el token.

| Parte | Qué hace |
|---|---|
| `config` | Lee una vez las variables del motor y las comprueba |
| `library` | Los modelos y rutas incorporados: OPUS-MT, NLLB-200 600M y 1.3B, M2M100 418M y 1.2B, y el modelo sin pesos para las pruebas |
| `catalogue` | Construye el catálogo a partir de la biblioteca o de un archivo de rutas: los modelos y, para cada par, la ruta con la mejor puntuación |
| `models` | Los adaptadores: `opus_mt` (OPUS-MT convertido a CTranslate2 int8, con la atención de la capa 4 del decodificador), `multilingual` (NLLB-200 y M2M100 ya convertidos), `fake`; `weights` obtiene una sola vez los pesos en una revisión exacta |
| `sentences`, `text` | Une los segmentos en frases, corta los textos largos, reparte cada traducción entre sus segmentos por atención o por longitud, y detecta las traducciones rotas |
| `engine` | Traduce una llamada: ocupa una ranura, traduce en un solo lote, vuelve a traducir lo que parece roto y rechaza la llamada cuando no consigue producir una traducción utilizable |
| `capacity`, `admission` | Mide el contenedor, planifica las ranuras, los hilos y el lote, y responde `429` cuando todas las ranuras están ocupadas |
| `server` | `engine/v1`: estado de salud, capacidad, rutas, traducción y los contadores en `/metrics` |

| Ruta de `engine/v1` | Qué |
|---|---|
| `GET /engine/v1/health` | `200` una vez cargados los modelos, `503` antes; sin token |
| `GET /engine/v1/capacity` | Núcleos, ranuras, ranuras libres, hilos, lote, presupuesto de memoria, modelo, idiomas y modelos |
| `GET /engine/v1/routes` | Cada par con su modelo y su puntuación, y los idiomas |
| `POST /engine/v1/translate` | `{source, target, kind, items}`, con `kind` igual a `texts` o `segments`; responde un texto por elemento, la ruta y el número de traducciones rotas |
| `GET /metrics` | Contadores en el formato de texto de Prometheus |

El motor arranca su servidor HTTP de inmediato y carga sus modelos en segundo plano; su estado de salud responde `200` una vez cargados. Con `convert` como argumento (`python -m translation_engine convert`), solo obtiene y convierte los modelos de su catálogo, que es como se construye la imagen con los modelos dentro.

## La vida de una solicitud

![Los estados de una solicitud y de cada uno de sus idiomas de destino](./architecture-request-states.svg)

![Los trabajos de una solicitud entre el worker, el motor y la base de datos](./architecture-request-sequence.svg)

1. La `api` o el `subscriber` guardan, en una sola transacción, la solicitud, `queued`, con un destino por idioma, `pending`, y un trabajo `TRANSLATION_PLAN`.
2. El plan pide al motor sus rutas; para cada destino aparta los fragmentos que hay que copiar y los que hay que dejar, corta el resto en bloques de un solo idioma de origen y pone en cola un `TRANSLATION_BLOCK` por bloque. Un destino sin ruta desde el idioma principal falla con `pair_unsupported`.
3. Cada bloque se envía al motor. El primero publica `translation_started`; el último de un idioma pone en cola su `TRANSLATION_ASSEMBLY`.
4. El ensamblaje reconstruye el contenido, guarda el resultado con su huella, borra los bloques, publica `translation_completed` en tantas partes como exija `EVENT_MAX_BYTES` y cierra la solicitud si su idioma era el último abierto.
5. Cerrar una solicitud bloquea su fila, de modo que dos idiomas que terminan a la vez la cierran una sola vez, y publica `translation_request_completed`. El contenido de la solicitud se borra cuando termina.

## Robustez

| Fallo | Qué ocurre |
|---|---|
| Un `worker` muere | Sus trabajos quedan reservados hasta que caduca su reserva, cinco minutos después de la última renovación, y otro worker los toma |
| Motor lleno | `429` con `Retry-After`: el bloque espera de 2 a 3 segundos sin gastar un intento |
| Motor que falla | Sin respuesta, un tiempo de espera agotado, un `5xx` o un rechazo distinto de `pair_unsupported` y `translation_broken`: se gasta el intento y el trabajo se reintenta tras una espera aleatoria de hasta 2, 4, 8 segundos y así sucesivamente, con un tope de 15 minutos |
| Otros errores en un trabajo | Se gasta el intento y el trabajo se reintenta con la misma espera |
| Se agotan los intentos | El intento que alcanza `WORKER_MAX_ATTEMPTS` (10) termina el trabajo en `FAILED`, tras unas esperas que suman de media unos 8.5 minutos y como máximo unos 17 minutos: hace fallar su idioma, o su solicitud en el caso de un plan, con `engine_unavailable` si un intento falló por culpa del motor y con `retries_exhausted` en los demás casos, y genera `notification_generated` en la misma transacción |
| Un idioma no puede traducirse | Falla por separado; los demás continúan y la solicitud se completa igualmente |
| Dos idiomas terminan a la vez | La fila de la solicitud se bloquea antes de cerrarla, así que exactamente uno la cierra |
| Broker caído | Los eventos se quedan en la bandeja de salida; las órdenes esperan en el broker |
| Cancelación durante el trabajo | Cada ejecutor comprueba el estado en la misma sentencia que lo cambia; los trabajos tardíos se omiten |
| Varios workers | Los trabajos se reclaman con `FOR UPDATE SKIP LOCKED`, así que nunca toman dos el mismo trabajo |
