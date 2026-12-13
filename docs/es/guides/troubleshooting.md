---
title: Resolución de problemas
summary: Los síntomas que puede observar, su causa y qué hacer, desde un proceso que no arranca hasta una traducción que espera, falla o vuelve con una forma equivocada.
order: 130
---

Busque el síntoma en las tablas y, cuando la haya, lea la breve explicación que sigue. [Errores](page:reference/errors) enumera todos los códigos con su significado.

## Arranque

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Un proceso se detiene de inmediato con `The api environment is not usable:` (o `worker`, `subscriber`, `publisher`) seguido de una lista | Falta una variable o tiene un valor incorrecto. Se enumeran todos los problemas | Corregir cada variable indicada. Véase [Variables de entorno](page:reference/environment-variables) |
| La API se detiene con `set AUTH_KEYS_FILE, AUTH_JWT_ISSUER or both` | No hay configurada ninguna forma de autenticación | Fijar el archivo de claves, un emisor de tokens o ambos |
| La API o el `worker` se detienen con `ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters` | El archivo del token falta, está vacío o es demasiado corto | Crearlo como en [Instalación](page:getting-started/installation) |
| El motor se detiene con el mismo mensaje | Lo mismo, en el lado del motor | Dar al motor el mismo archivo de token |
| El motor se detiene con `ENGINE_MODEL is '…', which is not a model of the engine` | Un nombre que no es una de las elecciones incorporadas | Usar `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m`, `m2m100-1.2b` o `fake` |
| El motor se detiene con `The model … has no code for …` o `does not translate …` | Un idioma de `ENGINE_LANGUAGES`, o de un archivo de rutas, que el modelo no conoce | Eliminarlo o indicar su código en `tags`; véase [Elegir un modelo](page:guides/choose-a-model) |
| Con Docker Compose, la API y el `worker` no arrancan nunca | La migración ha fallado, a menudo porque `POSTGRES_PASSWORD` no coincide con la contraseña de `DATABASE_URL` | Leer `docker compose logs migrate` |
| El motor sigue en `loading` y nunca está listo | Su imagen no contiene los pesos del modelo que se le ha indicado y no puede obtenerlos | Construir la imagen con el modelo deseado; no cambiar `ENGINE_MODEL` en el entorno de una imagen construida para otro |

## Llamadas a la API

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `401 unauthorized` en todas las llamadas | La clave es incorrecta, está revocada o ha caducado, o no se ha podido leer el archivo de claves | Revisar la clave; buscar `The keys file could not be read` en el registro de la API |
| `403 insufficient_scope` | A la credencial le falta el ámbito indicado en `detail` | Usar una credencial con ese ámbito |
| `429 rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` llamadas en un minuto desde una identidad | Reducir el ritmo o subir el límite |
| `413` | El cuerpo supera `BODY_LIMIT_BYTES` | Dividir el contenido |
| `409 request_uuid_taken` | Otro solicitante ya ha usado ese `request.uuid` | Usar otro uuid |
| `404 not_found` para una traducción que usted pidió | Se pidió con otra credencial o mediante una orden | Leerla con la misma credencial o con `translations:read_all` |
| `503 engine_unavailable` en `/v1/routes`, `/v1/languages` o `/v1/operations/engine` | La API no llega al motor, o el motor rechaza su token | Revisar `ENGINE_URL`, la política de red del motor y que ambos lados lean el mismo token |
| `422` con el código `unauthorized` en `POST /v1/translate` | El motor ha rechazado el token de la API | Dar a la API y al motor el mismo token |
| `503 engine_busy` en `POST /v1/translate`, con frecuencia | Los bloques de las traducciones guardadas ocupan todas las ranuras | Dar al motor más ranuras o reducir `WORKER_CONCURRENCY` |

## Traducciones que esperan

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Las solicitudes siguen en `queued` | No hay ningún `worker` en marcha, o no llega a la base de datos | Arrancar un `worker`; leer su registro |
| Los bloques siguen en `pending` y `oldest_pending_seconds` crece | El motor está lleno: `translation_engine_refused_full_total` crece | Dar más núcleos al motor o revisar `WORKER_CONCURRENCY` frente a sus ranuras |
| Los bloques están en `retrying` y los idiomas fallan con `engine_unavailable` | Las llamadas al motor fallan: no responde, responde con un error o rechaza la llamada | Leer las líneas de error del `worker`. Véase más abajo |
| No llegan los eventos | `EVENTS_ENABLED=false`, el `publisher` no está en marcha o no llega al broker | Activar los eventos, arrancar el `publisher`, revisar `RABBITMQ_URL` |
| Los eventos se publican, pero su cola no recibe nada | Su cola está enlazada a otras claves de enrutamiento o a otro exchange | Enlazarla a `<EVENT_NAMESPACE>.<name>` en `EVENT_EXCHANGE` |
| Las órdenes no se recogen | Falta la propiedad AMQP `type` del mensaje o no es la clave de enrutamiento, o la clave de enrutamiento es incorrecta | Fijar `type` con la clave de enrutamiento, como `translation.translate_content` |
| Las órdenes se recogen pero no ocurre nada | La orden no cumple su esquema; el `subscriber` registra `Ignored the order` con el motivo | Corregir la orden; `request.uuid` es obligatorio |
| Las órdenes acaban en `<ORDER_QUEUE>.dead` | No se pudieron guardar `ORDER_MAX_ATTEMPTS` veces, normalmente porque la base de datos no respondía | Arreglar la base de datos y volver a publicarlas |

### Bloques que fallan por culpa del motor

Cuando una llamada al motor falla porque el motor no responde, tarda más de `ENGINE_TIMEOUT_MS`, responde con un error propio o rechaza la llamada por un motivo distinto de una ruta ausente o una traducción rota, se gasta el intento y el bloque se reintenta tras una espera aleatoria: hasta 2 segundos después del primer intento, 4 después del segundo, 8 después del tercero, duplicándose cada vez, con un máximo de 15 minutos. El intento que alcanza `WORKER_MAX_ATTEMPTS` (10 por defecto) hace fallar el idioma del bloque con `engine_unavailable` y publica `notification_generated`. Con el valor predeterminado, las esperas de un bloque suman de media unos 8.5 minutos y como máximo unos 17 minutos, lo que cubre un reinicio o una actualización del motor. El `worker` escribe una línea de error por cada intento fallido, con el código que dio el motor. Causas habituales:

| Código en el registro | Causa |
|---|---|
| `engine_unavailable` | El motor está caído, reiniciándose o inaccesible |
| `unauthorized` | El token del `worker` y el del motor son distintos |
| `invalid_request` | El bloque supera un límite del motor: `BLOCK_UNITS` por encima de `ENGINE_MAX_ITEMS`, o `UNIT_MAX_CHARACTERS` por encima de `ENGINE_MAX_ITEM_CHARS` |
| `engine_error` | El motor ha fallado mientras traducía; lea su registro |

Una vez corregida la causa, los bloques a los que aún les quedan intentos continúan por sí solos en su siguiente intento. Los idiomas que ya fallaron no vuelven: pídalos de nuevo con un `request.uuid` nuevo. Suba `WORKER_MAX_ATTEMPTS` solo si su motor tarda más que eso en volver, por ejemplo en un primer arranque que tiene que obtener sus pesos.

## Traducciones que fallan o vuelven mal

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Un idioma falla con `pair_unsupported` | Ninguna ruta traduce el idioma principal a ese idioma | Consultar `GET /v1/languages`; elegir un modelo que cubra el par |
| Algunos fragmentos vuelven en su propio idioma, contados en `untranslated` | Están en un idioma secundario sin ruta al idioma de destino | Es lo esperado. Usar un modelo que cubra ese idioma si lo necesita |
| Un idioma falla con `translation_broken` | Tres traducciones seguidas, o todas las de una llamada, salieron rotas | Revisar el texto: ruido, caracteres repetidos o texto que no es lenguaje |
| Un idioma falla con `retries_exhausted` después de terminar sus bloques | Ha fallado su ensamblaje. Una causa: un elemento del resultado no cabe en un evento de `EVENT_MAX_BYTES`; el `worker` registra `An item of … bytes does not fit in an event of … bytes` | Subir `EVENT_MAX_BYTES` |
| Un idioma o la solicitud fallan con `engine_unavailable` | Su trabajo agotó los intentos, y al menos uno falló por culpa del motor | Véase «Bloques que fallan por culpa del motor» más arriba; volver a pedirla cuando el motor funcione |
| Las palabras de los subtítulos aparecen un segmento tarde o pronto | Con NLLB-200 y M2M100, una frase se reparte entre sus segmentos por longitud | Usar `opus-mt` para sus cinco idiomas; véase [Segmentos y alineación](page:concepts/segments-and-alignment) |
| Parte del marcado de un documento Markdown vuelve traducido | Es una construcción que el servicio no reconoce | Usar un código en línea o un bloque de código, o HTML en línea |
| Una frase de un documento se traduce en dos mitades | Está escrita en dos líneas | Escribir cada párrafo en una sola línea |
| `409 result_not_ready` | El idioma no está `done` | Esperar o leer su `failure` |
| `410 result_expired` | El resultado superó `RESULT_RETENTION_HOURS`, o la solicitud se canceló | Volver a pedir la traducción |

## El motor y la máquina

| Síntoma | Causa | Qué hacer |
|---|---|---|
| El motor muere por falta de memoria | `ENGINE_SLOTS` o `ENGINE_BATCH_TOKENS` fijados a mano demasiado altos, `ENGINE_MEMORY_SHARE` demasiado alto o las cifras de memoria de un archivo de rutas demasiado bajas | Reducirlos o dar más memoria al contenedor |
| El motor planifica más ranuras que los núcleos que obtiene | El contenedor no tiene límite de procesador, como en el archivo de Compose, así que cuenta todos los núcleos de la máquina | Fijar un límite de procesador, o fijar `ENGINE_SLOTS` y `ENGINE_THREADS_PER_SLOT` |
| En Kubernetes, el motor planifica 1 ranura | La base lo limita a 4 núcleos y, con 4 hilos por ranura, eso da 1 ranura; el overlay de ejemplo fija `WORKER_CONCURRENCY=1` para que coincida | Es lo esperado. Para tener más ranuras, subir el límite de procesador del motor en su overlay y subir `WORKER_CONCURRENCY` en consecuencia |
| Las traducciones son lentas y `slots_free` está a menudo por encima de cero | Los workers piden menos bloques que ranuras hay | Subir `WORKER_CONCURRENCY` o añadir workers |
| El motor tarda en arrancar | Carga sus modelos antes de estar listo; cada modelo incorporado se cargó en 4 a 7 segundos en una comprobación dentro del motor en 4 núcleos | Esperar a que `GET /engine/v1/health` responda `200` |
