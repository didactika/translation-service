---
id: DOM
status: draft
origin: code
sourceOfTruth: code
---

# Modelo de dominio

## Propósito

Traducir un texto corto es sencillo; traducir todo lo demás no lo es. Los segmentos con tiempos pierden sus tiempos cuando se traducen como texto plano, los documentos pierden sus marcas, un texto con un pasaje en otro idioma sale mal, un trabajo largo se pierde cuando falla una máquina, y cada aplicación acaba montando su propio modelo y su propia cola. El servicio traduce textos sueltos, segmentos con tiempos y documentos enteros por la mejor ruta que tiene la máquina para cada par de idiomas, conservando los tiempos de los segmentos y el formato de los documentos. Este modelo da nombre a los conceptos de ese trabajo.

## Jerarquía de entidades

La posición vertical de una entidad expresa su importancia para el objetivo del proyecto. No es herencia ni composición UML.

| Nivel | Significado | Entidades | Por qué están aquí |
| --- | --- | --- | --- |
| 1 | Núcleo: el proyecto no existe sin ellas | Solicitud | El servicio existe para recibir una solicitud de traducción de un contenido y llevarla hasta el final. |
| 2 | Estructurales: dependen directamente del núcleo | Contenido, Destino, Resultado | Una solicitud lleva un contenido, pide uno o varios idiomas de destino y termina con un resultado por idioma. |
| 3 | Detalle: matizan o especializan el nivel 2 | Pieza, Bloque, Trabajo | El contenido se corta en piezas en su idioma; las piezas de un idioma se agrupan en bloques; cada paso del trabajo es un trabajo de la cola. |
| 4 | Apoyo: catálogos, auditoría, configuración | Ruta, Credencial, Mensaje | Deciden quién puede pedir, qué modelo traduce cada par y cómo se enteran otros servicios del trabajo. |

## Diagramas

![Modelo de dominio](./domain-model.svg)

![Modelo de dominio simplificado](./domain-model-simple.svg)

## Diccionario de entidades

| Entidad | Nivel | Definición | Atributos clave | Atributos omitidos y por qué |
| --- | --- | --- | --- | --- |
| Solicitud | 1 | Una petición de traducción de un contenido a uno o varios idiomas, por la API o por una orden. | `uuid`, `reference`, `priority`, `source_language`, `status`, `history`, `failure` | Los contadores y los tiempos están en el [modelo de datos](../design/data-model/data-model.svg). |
| Contenido | 2 | Lo que se traduce: `texts` sueltos, `segments` con tiempos o un `document` en `plain`, `markdown` o `html`. Cada pieza puede llevar su propio idioma. | `kind`, las piezas, el formato | Se guarda dentro de su solicitud y se borra cuando la solicitud termina. |
| Destino | 2 | Un idioma pedido, que avanza por su cuenta. | `language`, `status`, `routes`, `copied`, `untranslated`, `review`, `failure` | Los contadores de bloques están en el modelo de datos. `review` enumera las piezas que quedaron sin traducción, `{index, reason}`. |
| Resultado | 2 | Todo el contenido en un idioma una vez terminado. | `content`, `item_count`, `sha256`, `bytes`, `routes`, `expires_at` | |
| Pieza | 3 | Una pieza del contenido en su idioma: un texto, un segmento o un pasaje de un documento. | posición, `language`, texto | Las piezas se calculan a partir del contenido; nunca se guardan como filas. |
| Bloque | 3 | Un grupo de hasta `BLOCK_UNITS` piezas de un mismo idioma de origen, traducido en una llamada al motor. | `language`, `index`, `source`, `units`, `broken` | Guarda las posiciones de sus piezas, no su texto, y las posiciones cuya traducción salió rota; sus elementos y traducciones se borran al terminar su idioma. |
| Trabajo | 3 | Una unidad de trabajo de la cola: planificación, bloque, montaje o retención. | `type`, `status`, `attempts`, `available_at` | |
| Ruta | 4 | El modelo que traduce un par de idiomas, con su puntuación. | `source`, `target`, `model`, `score` | Las rutas son configuración del motor, no una tabla. |
| Credencial | 4 | Una clave de servicio o un token que identifica a un solicitante y lleva permisos. | id, permisos, caducidad | De una clave de servicio solo se guarda el hash, en un fichero. |
| Mensaje | 4 | Una orden recibida o un evento publicado en el bus. | tipo, `uuid`, `fired_at` | Los guarda la librería de mensajería. |

## Reglas de negocio

| ID | Regla | Entidades | Origen |
| --- | --- | --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo; uno usado por otro solicitante se rechaza. | Solicitud | `RequestsService.store`, `repeated` |
| RN-002 | Se rechaza el contenido que supera `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` o `MAX_TARGETS`. | Solicitud, Contenido | `RequestsService.check` |
| RN-003 | Cada pieza se traduce desde su propio idioma; una pieza que ya está en el idioma de destino se copia; una pieza en un idioma sin ruta se deja tal cual y se cuenta. | Pieza, Destino | `PlanRunner.planTarget`, `ContentUnitsBuilder` |
| RN-004 | Un idioma de destino sin ruta desde el idioma principal falla solo con `pair_unsupported`. | Destino, Ruta | `PlanRunner` |
| RN-005 | Los segmentos conservan sus tiempos; los documentos conservan sus marcas. | Contenido, Resultado | `DocumentCodec`, `engine/translation_engine/sentences.py` |
| RN-006 | Un motor lleno, un motor que carga un modelo y un motor que no responde o se queda colgado hacen esperar a un trabajo sin gastar intento; un motor que falla se vuelve a probar, y cada fallo gasta un intento; un motor que rechaza una llamada para siempre hace fallar el idioma de inmediato. | Trabajo | `EngineOutcomes` |
| RN-007 | Una solicitud termina `completed` si todos los idiomas están hechos, `partially_completed` si unos están hechos y otros han fallado, y `failed`, siempre con un fallo, si no está hecho ninguno. | Solicitud, Destino | `RequestLedger.closeIfDone` |
| RN-008 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `translations:read_all`; cualquier otra responde `404`. | Solicitud, Credencial | `RequestsService.visible` |
| RN-009 | Un resultado existe desde que su idioma termina hasta `RESULT_RETENTION_HOURS` después. | Resultado | `AssemblyRunner`, `RetentionRunner` |
| RN-010 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, con `translation_canceled`, y la solicitud no crea trabajo cuando llega. | Solicitud, Mensaje | `RequestsService.cancelOrder` |
| RN-011 | Cada `translation_completed` lleva todo el contenido de un idioma, en partes ordenadas cuando no cabe en `EVENT_MAX_BYTES`, cada una con la huella del conjunto. | Mensaje, Resultado | `ContentParts` |
| RN-012 | Un evento se publica si y solo si se guardó su cambio. | Mensaje | `EventOutbox` |
| RN-013 | Un trabajo que agota sus intentos hace fallar su idioma, o su solicitud si es una planificación, y lanza `notification_generated`. | Trabajo, Destino, Solicitud | `ServiceWorker`, `RequestLedger` |
| RN-014 | Una traducción inmediata está limitada por `IMMEDIATE_MAX_TEXTS` e `IMMEDIATE_MAX_CHARACTERS` y no guarda nada. | Ruta | `ImmediateTranslationService` |
| RN-015 | El contenido de una solicitud se borra cuando la solicitud termina. | Solicitud, Contenido | `RequestLedger.closeIfDone`, `cancel` |
| RN-016 | Los modelos salen de la configuración (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); para cada par gana la ruta con mejor puntuación, y cada ruta es un solo modelo. | Ruta | `engine/translation_engine/catalogue.py` |
| RN-017 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena. | Mensaje | `MessageGuard` |
| RN-018 | Dos idiomas que terminan a la vez cierran su solicitud exactamente una vez: la fila de la solicitud se bloquea antes de cerrarla. | Solicitud | `RequestLedger.closeIfDone` |
| RN-019 | Una clave de servicio quitada de `AUTH_KEYS_FILE` deja de aceptarse sin reiniciar. | Credencial | `ServiceKeyStore` |
| RN-020 | Una respuesta del motor se guarda cuando trae una traducción por elemento. Los elementos que el motor señala como rotos, después de volver a probar cada uno, se guardan como los dejó (vacíos, o el original cuando es una sola palabra corta) y sus posiciones se anotan en el bloque, en lugar de hacer fallar el idioma. Una respuesta corta, una traducción en blanco que el motor no ha señalado o un motor que señala elementos rotos sin decir cuáles se vuelven a pedir, gastando un intento, hasta `BLOCK_BROKEN_RETRIES` veces; después el idioma falla con `translation_broken`. El motor hace fallar una llamada con `translation_broken` solo cuando todos sus textos están rotos. | Bloque, Destino | `BlockRunner.problemOf`, `BlockRunner.brokenOf`, `engine/translation_engine/engine.py` |
| RN-021 | Solo se puede cancelar una solicitud que aún está en curso; una que ha terminado conserva sus resultados. | Solicitud, Resultado | `RequestLedger.cancel` |
| RN-022 | Todo cambio en una solicitud, sus idiomas o sus bloques bloquea primero la solicitud. | Solicitud, Destino, Bloque | `RequestLedger.lock` |
| RN-023 | Cuando se monta un idioma, las posiciones que sus bloques dejaron rotas pasan a ser su `review`: `[{index, reason: "broken"}]`, donde `index` es la posición de la pieza en el contenido enviado (el segmento, si son segmentos con tiempos). Aparece en el destino de la API, en su resultado y en cada parte de `translation_completed`; está vacío cuando no quedó nada, y un cliente anterior a él interpreta su ausencia como que no hay nada que revisar. | Destino, Resultado, Mensaje | `AssemblyRunner`, `request.views.ts` |
| RN-024 | Una traducción que repite la misma palabra igual que su original ("bla bla bla") no está rota: la repetición solo cuenta como rotura cuando el original no se repite. | Bloque | `engine/translation_engine/text.py` (`looks_broken`, `repeats_itself`) |
| RN-025 | Una traducción inmediata conserva el orden de sus textos: un texto cuya traducción sigue rota vuelve tal como lo escribió el modelo (se pide al motor con `keep_broken`) y se nombra en `errors` con el código `translation_broken`; la llamada nunca falla por textos rotos. | Ruta | `ImmediateTranslationService.translate`, `engine/translation_engine/engine.py` (`_translate_checked`) |

## Ciclos de vida

Diagrama de estados de una solicitud. `completed`, `partially_completed`, `failed` y `canceled` son finales. Cada transición nombra el caso de uso que la provoca.

![Ciclo de vida de una solicitud](./entity-states/entity-states.svg)

Diagrama de estados de un idioma de destino. Cada idioma avanza por su cuenta.

![Ciclo de vida de un idioma de destino](./entity-states/target-states.svg)

Diagrama de estados de un bloque. La API no muestra los bloques; sus filas se conservan mientras exista su solicitud.

![Ciclo de vida de un bloque](./entity-states/block-states.svg)

Diagrama de estados de un trabajo de la cola.

![Ciclo de vida de un trabajo](./entity-states/job-states.svg)
