---
title: Variables de entorno
summary: Todas las variables de los cuatro procesos del plano de control, del motor, de la construcción de la imagen del motor y del archivo de Compose, con su valor predeterminado, quién la lee, los valores que acepta y cuándo cambiarla.
order: 10
---

El servicio se configura solo mediante variables de entorno. Esta página las enumera todas.

Cómo leer las tablas:

- **La lee** indica los procesos que usan la variable: `api`, `worker`, `subscriber`, `publisher`, o «Todos» para los cuatro. Cada proceso valida solo los grupos de variables que necesita, y nunca pide una variable que no usa.
- **Valor predeterminado** es el valor que se usa cuando la variable no está fijada. Un valor vacío cuenta como no fijado. «Ninguno» significa que no hay valor predeterminado; «obligatoria» significa que el proceso no arranca sin ella.
- Cada proceso comprueba sus variables al arrancar. Con un valor ausente o incorrecto se detiene de inmediato y enumera todos los problemas.
- Las variables del plano de control y las del motor están separadas: el motor tiene su propia imagen y su propio entorno. El token es el único valor que deben compartir ambos lados: `ENGINE_TOKEN_FILE` o `ENGINE_TOKEN`.

En la configuración de Compose, el plano de control lee `translation-service.env` y el motor lee `engine.env`. En Kubernetes proceden de los config maps `translation-service-config` y `translation-service-engine-config` y del secreto `translation-service-env`.

## Plano de control

### Servicio

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `SERVICE_NAME` | `translation-service` | Todos | Texto | El nombre del servicio. En esta versión no cambia ningún comportamiento |
| `SERVICE_ENVIRONMENT` | `production` | Todos | `development`, `test`, `production` | El tipo de entorno. Fija el nivel de registro predeterminado y, fuera de `production`, los procesos leen además un archivo `.env`. La imagen fija `production`; déjelo así en cualquier despliegue |
| `SERVICE_LOG_LEVEL` | `INFO` en producción, `DEBUG` en los demás casos | Todos | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | Cuánto escribe cada proceso en su registro. Súbalo a `DEBUG` para investigar un problema; `NONE` silencia el registro |

Cada proceso fija `RUNTIME_NAME` por sí mismo al arrancar, como `api`, `worker`, `subscriber` o `publisher`; no la fije. La imagen fija `NODE_ENV=production`.

### Base de datos

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `DATABASE_URL` | Se construye a partir de las variables `DB_*` | Todos, y la migración | Una dirección que empieza por `postgres://` o `postgresql://` | La base de datos PostgreSQL del servicio. Fíjela, o fije las variables `DB_*` siguientes |
| `DB_HOST` | `localhost` | Todos, y la migración | Nombre de host | Host de la base de datos; solo se usa cuando `DATABASE_URL` no está fijada |
| `DB_PORT` | `5432` | Todos, y la migración | Puerto | Puerto de la base de datos; solo se usa cuando `DATABASE_URL` no está fijada |
| `DB_NAME` | `translation` | Todos, y la migración | Texto | Nombre de la base de datos; solo se usa cuando `DATABASE_URL` no está fijada |
| `DB_USERNAME` | `postgres` | Todos, y la migración | Texto | Usuario; solo se usa cuando `DATABASE_URL` no está fijada |
| `DB_PASSWORD` | `postgres` | Todos, y la migración | Texto | Contraseña; solo se usa cuando `DATABASE_URL` no está fijada. Cámbiela siempre |
| `DB_CONNECTION_LIMIT` | `10` | Todos, y la migración | Número entero | Conexiones que abre como mucho el pool de cada proceso, también con `DATABASE_URL`; sin la variable, `connection_limit` de la dirección y, si no, 10. Auméntela para un worker con un `WORKER_CONCURRENCY` alto. Vea [Rendimiento de la cola y la base de datos](page:guides/queue-performance) |
| `DB_POOL_TIMEOUT` | `20` | Todos, y la migración | Segundos | Cuánto espera una consulta a que quede libre una conexión del pool antes de fallar, también con `DATABASE_URL`; sin la variable, `pool_timeout` de la dirección y, si no, 20 |
| `DB_PGBOUNCER` | Sin fijar | Todos, y la migración | `true` | Asígnele `true` cuando `DB_HOST` sea un PgBouncer en modo transacción (con `DATABASE_URL`, añádale `pgbouncer=true`). Cada conexión se abre entonces sin `jit=off`, que PgBouncer rechaza como opción de arranque: desactive JIT para el rol (`ALTER ROLE ... SET jit = off`) |
| `DB_TRANSACTION_MAX_WAIT_MS` | `30000` | Todos | Número entero, como mínimo 1 | Espera máxima para iniciar una transacción de base de datos |
| `DB_TRANSACTION_TIMEOUT_MS` | `300000` | Todos | Número entero, como mínimo 1 | Duración máxima de una transacción de base de datos |

### API

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `PUBLIC_BASE_URL` | Obligatoria | `api` | Una dirección `http://` o `https://` | La dirección a la que llegan los clientes al servicio. Construye el `type` de cada error, como `https://translation.example.org/problems/not-found` |
| `APP_PORT` | `3000` | `api` | 1 a 65535 | Puerto en el que escucha la API |
| `RATE_LIMIT_PER_MINUTE` | `600` | `api` | Número entero, como mínimo 1 | Peticiones por minuto permitidas a una identidad, sumando todas las rutas, y autenticaciones fallidas por minuto permitidas a una dirección. Las rutas de estado de salud no cuentan. Por encima, la API responde `429 rate_limited` |
| `BODY_LIMIT_BYTES` | `16777216` | `api` | Número entero, como mínimo 1024 | Cuerpo de petición más grande, 16 MiB por defecto. Súbalo solo para documentos que no quepan |
| `TRUST_PROXY` | `false` | `api` | `true`, `false` | Leer la dirección del cliente de las cabeceras que añade un proxy inverso. Fíjela en `true` solo cuando la API esté detrás de un proxy que usted controle; de lo contrario, quienes llaman podrían falsificar su dirección |
| `CORS_ORIGINS` | Vacío | `api` | Orígenes separados por comas | Orígenes web cuyas páginas pueden llamar a la API desde un navegador. Vacío mantiene ese acceso desactivado |
| `EXTENSION_MODULES` | Vacío | `api` | Nombres separados por comas | Módulos de extensión que se cargan desde `src/modules/extensions/<name>/`. El servicio no incluye ninguno; déjela vacía salvo que haya construido los suyos |
| `CONTRACTS_DIR` | `docs/api` | `api` | Un directorio | De dónde se leen `openapi.yaml` y `asyncapi.yaml` para servirlos en `/v1/openapi.*` y `/v1/asyncapi.*`. La imagen los lleva en el lugar por defecto |

### Acceso

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `AUTH_KEYS_FILE` | Ninguno | `api` | Ruta de un archivo | El archivo JSON de claves de servicio. Debe fijarse al menos esta o `AUTH_JWT_ISSUER` |
| `AUTH_KEYS_RELOAD_SECONDS` | `30` | `api` | Número entero, como mínimo 1 | Con qué frecuencia máxima se comprueba si el archivo de claves ha cambiado. Un valor menor hace que una clave revocada deje de funcionar antes |
| `AUTH_JWT_ISSUER` | Ninguno | `api` | Texto | El emisor de los tokens aceptados, que se compara con la afirmación `iss`. Fijarla activa los tokens |
| `AUTH_JWT_AUDIENCE` | Ninguno | `api` | Texto | La audiencia que deben indicar los tokens, que se compara con `aud`. Obligatoria con `AUTH_JWT_ISSUER` |
| `AUTH_JWT_JWKS_URL` | Ninguno | `api` | Una dirección `http://` o `https://` | Dónde publica el emisor sus claves públicas. Esta o `AUTH_JWT_PUBLIC_KEY_FILE` es obligatoria con `AUTH_JWT_ISSUER` |
| `AUTH_JWT_PUBLIC_KEY_FILE` | Ninguno | `api` | Ruta de un archivo | Un archivo con la clave pública del emisor, en JWKS o PEM. Úsela cuando el servicio no pueda llegar al emisor |
| `AUTH_JWT_ALGORITHMS` | `RS256,PS256,ES256,EdDSA` | `api` | Nombres separados por comas | Algoritmos de firma aceptados. Redúzcala al que usa su emisor |
| `AUTH_JWT_SCOPE_CLAIM` | `scope` | `api` | Texto | Nombre de la afirmación que lleva los ámbitos. Cámbiela cuando su emisor use otro nombre |

### Conexión con el motor

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `ENGINE_URL` | `http://engine:8091` | `api`, `worker` | Una dirección `http://` o `https://` | Dónde está el motor. La base de Kubernetes fija `http://translation-service-engine:8091` |
| `ENGINE_TOKEN_FILE` | Ninguno | `api`, `worker` | Ruta de un archivo | Archivo con el token compartido con el motor, de al menos 32 caracteres. Prevalece sobre `ENGINE_TOKEN`. Una de las dos es obligatoria |
| `ENGINE_TOKEN` | Ninguno | `api`, `worker` | Texto, de al menos 32 caracteres | El propio token. Es preferible el archivo, que mantiene el secreto fuera del entorno |
| `ENGINE_TIMEOUT_MS` | `1800000` | `api`, `worker` | Número entero, como mínimo 1000 | Lo más que puede durar una llamada al motor, 30 minutos por defecto, desde que se envía hasta el final de su respuesta, sigan llegando datos o no. Una llamada que dura más cuenta como un motor que no responde: su trabajo lo espera sin gastar un intento |
| `ENGINE_CAPACITY_REFRESH_MS` | `60000` | `api`, `worker` | Número entero, como mínimo 1000 | Cada cuánto se vuelven a leer las ranuras del motor; el worker nunca le envía más traducciones a la vez |
| `ENGINE_UNAVAILABLE_GRACE_MS` | `300000` | `worker` | Número entero, 0 o más | Mientras no se puede usar el motor (sin respuesta, una llamada que supera `ENGINE_TIMEOUT_MS`, 401, 403, 404, 502, 503, 504), un trabajo lo espera sin gastar intentos. Durante este tiempo, contado desde su propia primera llamada sin respuesta, vuelve a preguntar cada 5 segundos; después, cada 30 segundos. Cuánto espera en total lo marca el límite del worker |
| `ENGINE_URGENT_WAIT_MS` | `5000` | `api`, `worker` | 0 a 600000 | Lo más que espera una traducción inmediata (`POST /v1/translate`) a una ranura libre de su proceso antes de responder `503 engine_busy` |
| `ENGINE_NOT_RESIDENT_LIMIT` | `30` | `api`, `worker` | 1 a 10000 | Respuestas seguidas de que el modelo de una ruta no está cargado (`409 model_not_resident`) tras las que un idioma falla con `model_not_resident` en lugar de volver a esperar |
| `ENGINE_BUSY_RETRY_MS` | `2000` | `api`, `worker` | Número entero, como mínimo 100 | Cuánto espera un bloque cuando el motor está lleno y no indica cuánto |

### Solicitudes y resultados

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `MAX_TARGETS` | `20` | `api`, `subscriber` | 1 a 200 | Máximo de idiomas de destino en una solicitud |
| `MAX_UNITS` | `50000` | `api`, `subscriber` | 1 a 1,000,000 | Máximo de fragmentos de texto en una solicitud |
| `MAX_CHARACTERS` | `5000000` | `api`, `subscriber` | Número entero, como mínimo 1000 | Máximo de caracteres en los fragmentos de una solicitud |
| `UNIT_MAX_CHARACTERS` | `20000` | `api`, `subscriber` | Número entero, como mínimo 100 | Máximo de caracteres en un fragmento. Manténgala como máximo en `ENGINE_MAX_ITEM_CHARS` del motor |
| `BLOCK_UNITS` | `200` | `worker` | 1 a 5000 | Máximo de fragmentos en un bloque. Redúzcala para que se repita menos tras una caída y el trabajo se reparta entre más ranuras; súbala para hacer menos llamadas al motor. Medido con 100, 200 y 400 segmentos, el motor tradujo tantas palabras por segundo con cada uno, y un bloque de 200 tardó la mitad que uno de 400 con menos memoria; véase [Eficiencia del motor](page:studies/engine-efficiency). Manténgala como máximo en `ENGINE_MAX_ITEMS` del motor |
| `IMMEDIATE_MAX_TEXTS` | `100` | `api` | 1 a 5000 | Máximo de textos en una llamada a `POST /v1/translate` |
| `IMMEDIATE_MAX_CHARACTERS` | `10000` | `api` | Número entero, como mínimo 100 | Máximo de caracteres en una llamada a `POST /v1/translate` |
| `RESULT_RETENTION_HOURS` | `168` | `worker` | Número entero, como mínimo 1 | Horas que se conserva un resultado después de terminar su idioma |

### Worker

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `WORKER_CONCURRENCY` | `0` | `worker` | 0 a 256 | Bloques que un worker ejecuta a la vez como mucho. `0`: el doble de las ranuras del motor, para que una ranura nunca espere mientras un bloque lee o escribe en la base de datos; las llamadas siguen llegando al motor como mucho tantas a la vez como ranuras tiene. Un valor mayor se reduce al doble de las ranuras |
| `WORKER_PLAN_CONCURRENCY` | `2` | `worker` | 1 a 64 | Planes que un worker ejecuta a la vez |
| `BLOCK_BROKEN_RETRIES` | `2` | `worker` | 0 a 20 | Cuántas veces se vuelve a pedir un bloque, gastando un intento cada vez, cuando el motor responde corto o con elementos rotos que no señala (los que señala se guardan para revisión). Una respuesta así más hace fallar el idioma con `translation_broken` |
| `ENGINE_WORKER_REPLICAS` | `1` | `worker` | 1 a 1000 | Cuántas réplicas del worker se ejecutan. Cada worker envía al motor como mucho sus ranuras divididas entre este valor, redondeando hacia abajo (al menos una), para que entre todos los workers nunca envíen más bloques que ranuras tiene el motor; un worker sigue ejecutando el doble de bloques a la vez. Mantenga las ranuras del motor como múltiplo de este valor: con 2 ranuras y 3 réplicas, sobra una llamada que se rechaza, y con 4 ranuras y 3 réplicas una ranura queda ociosa, y el worker lo indica en su registro. La API no cuenta: sus llamadas son urgentes y el motor les da su siguiente ranura libre por delante de cualquier bloque |
| `WORKER_BLOCKS_PER_REQUEST` | `0` | `worker` | 0 a 10000 | Bloques de una solicitud en marcha a la vez como mucho, entre todos los workers. `0`: el reparto, `ceil(ranuras / solicitudes con bloques)` llamadas en el motor por solicitud, el doble de bloques; véase [Bloques y capacidad](page:concepts/blocks-and-capacity) |
| `WORKER_MAX_ATTEMPTS` | `10` | `worker` | 1 a 50 | Intentos de un trabajo antes de que haga fallar su idioma o su solicitud. Cuenta cada intento fallido, incluidos los fallos del motor; un motor lleno no cuesta ninguno. Con 10, las esperas entre intentos suman de media unos 8.5 minutos y como máximo unos 17 minutos, lo que cubre un reinicio o una actualización del motor. Súbala solo si su motor tarda más en volver, por ejemplo en un primer arranque que tiene que obtener sus pesos. Véase [Cómo funciona](page:concepts/how-it-works) |
| `WORKER_POLL_MIN_MS` | `500` | `worker` | Número entero, como mínimo 50 | Espera mínima entre dos consultas a la cola |
| `WORKER_POLL_MAX_MS` | `5000` | `worker` | Número entero, como mínimo 100 | Espera máxima entre dos consultas a la cola cuando está vacía. La reserva de un trabajo dura diez veces este valor, y como mínimo cinco minutos |

### Retención

Todas las lee el `worker`. Cada una es un número entero, como mínimo 1, salvo `RETENTION_INTERVAL_MS`, como mínimo 1000.

| Variable | Valor predeterminado | Qué hace |
|---|---|---|
| `RETENTION_INTERVAL_MS` | `3600000` | Con qué frecuencia se ponen en cola los trabajos de limpieza, una hora por defecto |
| `RETENTION_REQUEST_DAYS` | `30` | Días que se conserva una solicitud terminada, con sus idiomas y su historial |
| `RETENTION_FINISHED_JOB_DAYS` | `7` | Días que se conserva en la tabla de la cola un trabajo completado, omitido o cancelado |
| `RETENTION_FAILED_JOB_DAYS` | `30` | Días que se conserva un trabajo fallido, para investigarlo |
| `RETENTION_ENGINE_CALL_DAYS` | `30` | Días que se conserva el registro de una llamada al motor desde su último cambio |
| `RETENTION_AUDIT_DAYS` | `365` | Días que se conserva el registro de auditoría |
| `RETENTION_MESSAGE_DAYS` | `7` | Días que se conserva un evento ya publicado, una orden a otro servicio abandonada o una orden ya tratada |
| `RETENTION_METRIC_DAYS` | `30` | Días que se conservan las métricas de la biblioteca de mensajería |

### Eventos

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `EVENTS_ENABLED` | `true` | `api`, `worker`, `subscriber` | `true`, `false` | Escribir los eventos en la bandeja de salida. Fíjela en `false` cuando nadie consuma eventos y no haya ningún `publisher` en marcha, para que la bandeja de salida no crezca |
| `EVENT_NAMESPACE` | `translation` | Todos | Letras minúsculas, dígitos, puntos, guiones y guiones bajos | Prefijo de las claves de enrutamiento de órdenes y eventos |
| `EVENT_MAX_BYTES` | `1048576` | `api`, `worker`, `subscriber` | Número entero, como mínimo 4096 | Evento más grande, medido como JSON. Un contenido mayor se publica en partes ordenadas. Redúzcala si su broker limita los mensajes por debajo de 1 MiB |

### Bus de mensajes

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `RABBITMQ_URL` | Obligatoria | `publisher`, `subscriber` | Una dirección que empieza por `amqp://` o `amqps://` | El broker, con usuario, contraseña y host virtual. Use `amqps`: así la conexión se cifra con TLS y se comprueba el certificado del broker |
| `NODE_EXTRA_CA_CERTS` | Ninguno | `publisher`, `subscriber` | Ruta de un archivo PEM | Una variable del propio Node.js, que se lee al arrancar el proceso: autoridades de certificación adicionales en las que confiar. Defínala cuando el certificado del broker lo emita una autoridad de certificación privada, para que una conexión `amqps://` pueda comprobarlo |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | El exchange de tipo topic de las órdenes y los eventos |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | Número entero, como mínimo 100 | Con qué frecuencia lee el `publisher` la bandeja de salida. Redúzcala para que los eventos lleguen antes |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | 1 a 10000 | Eventos enviados por cada lectura de la bandeja de salida |
| `OUTBOX_ORDER_RETRY_MS` | `60000` | `publisher` | 1000 o más | Espera antes de volver a enviar una orden cuyo receptor aún no tiene cola. Un hecho del servicio que nadie escucha no se vuelve a enviar: cuenta como publicado |
| `OUTBOX_ORDER_MAX_AGE_MS` | `86400000` | `publisher` | 60000 o más | Cuánto tiempo se intenta enviar una orden a otro servicio, desde que se registró, mientras ninguna cola la toma. Después se aparta (`ABANDONED`) y se publica `notification_generated` (`order_undeliverable`) |
| `RESILIENTMQ_METRICS_ENABLED` | `true` | `publisher`, `subscriber` | `true`, `false` | Conservar las cifras de la biblioteca de mensajería que muestra `GET /v1/operations/metrics` |
| `ORDER_QUEUE` | `translation.orders` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola de la que se leen las órdenes |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola en la que una orden espera `ORDER_RETRY_DELAY_MS` antes de volver a intentarse |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola de las órdenes que agotaron sus intentos. Puede ser una sola cola compartida con otros servicios |
| `ORDER_PREFETCH` | `16` | `subscriber` | 1 a 1000 | Órdenes que se toman del broker a la vez |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | 1 a 100 | Intentos de guardar una orden antes de que vaya a la cola `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Número entero, como mínimo 100 | Espera antes de reintentar una orden |

### Seguridad de los mensajes

Cada parte es opcional, está desactivada por defecto y se activa por sí sola. `api`, `worker` y `subscriber` firman lo que escriben en la bandeja de salida, y `subscriber` además comprueba las órdenes que recibe. El `publisher` solo envía mensajes que ya están firmados, por lo que no lee ninguna de estas variables. Cada archivo indicado se lee una vez, al arrancar el proceso: un archivo que falta o que contiene una clave de otro tipo detiene el proceso de inmediato. Véase [Seguridad](page:concepts/security) para saber de qué protege cada parte.

| Variable | Valor predeterminado | La lee | Valores | Qué hace |
|---|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo con una clave privada Ed25519 en PEM | Firma cada mensaje que el servicio escribe en su bandeja de salida. La huella de la clave viaja en la cabecera `x-signature-key` y la firma en `x-signature`. Vacía, los mensajes se envían sin firmar. Entregue el mismo archivo a los tres procesos |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify`, `require` | Cómo se comprueba la firma de cada orden recibida. `off` no la mira. `verify` rechaza una orden firmada con una clave desconocida, con una clave que no puede firmar su tipo o con una firma que no se sostiene, y acepta las órdenes sin firmar. `require` rechaza además las órdenes sin firmar. Cualquier valor distinto de `off` necesita `EVENT_TRUSTED_KEYS_FILE` |
| `EVENT_TRUSTED_KEYS_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo JSON `{"keys":[{"name","public_key","types"}]}` | Las claves públicas Ed25519 cuyas firmas acepta el servicio, cada una con un nombre para el registro y, en `types`, los tipos de mensaje que puede firmar: un tipo exacto como `translation.translate_content`, o un prefijo terminado en `*` como `translation.*`. Si `types` está vacío o no aparece, la clave puede firmar cualquier tipo |
| `EVENT_RECIPIENT_KEYS_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo JSON `{"keys":[{"namespace","public_key"}]}` | La clave pública X25519 de cada destinatario, por su espacio de nombres. Un campo sensible que se envía a un destinatario de esta lista se sella para él; de lo contrario viaja en claro, protegido solo por TLS. Solo se usa la primera entrada de cada espacio de nombres. Los eventos de este servicio no llevan ningún campo sensible, así que en esta versión el archivo no cambia ninguno de ellos |
| `EVENT_ENCRYPTION_KEY_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo con una o varias claves privadas X25519 en PEM | Las claves que abren los campos sellados para este servicio. Las órdenes de este servicio no llevan ningún campo que deba sellarse, pero un campo que llegue sellado de todos modos se abre con estas claves; uno que ninguna de ellas abre hace que se rechace la orden |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `require` | `require` rechaza una orden en la que llegan en claro campos que el servicio espera sellados. Este servicio no espera ninguno, así que en esta versión `require` no cambia nada. `require` necesita `EVENT_ENCRYPTION_KEY_FILE` |

`node dist/main.keys.js --event-keys --namespace translation` crea las dos claves privadas e imprime las entradas que los demás servicios añaden a sus archivos. [Eventos y órdenes](page:guides/events-and-orders) muestra el procedimiento completo.

## Motor

Todas las variables de esta parte las lee solo el motor.

### Conexión y acceso

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_PORT` | `8091` | Número entero, como mínimo 1 | Puerto en el que escucha el motor |
| `ENGINE_TOKEN_FILE` | Ninguno | Ruta de un archivo | Archivo con el token compartido con el plano de control, de al menos 32 caracteres. Prevalece sobre `ENGINE_TOKEN`. Una de las dos es obligatoria |
| `ENGINE_TOKEN` | Ninguno | Texto, de al menos 32 caracteres | El propio token |

### Modelos y rutas

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_MODEL` | `opus-mt`; la imagen fija el valor con el que se construyó | `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m`, `m2m100-1.2b`, `fake` | La elección de modelo incorporada. `fake` ejecuta un modelo sin pesos, para pruebas, y prevalece incluso sobre un archivo de rutas. Deje el valor con el que se construyó la imagen; véase [Elegir un modelo](page:guides/choose-a-model) |
| `ENGINE_LANGUAGES` | `en,es,fr,it,pt`; la imagen fija el valor con el que se construyó | Códigos separados por comas, al menos dos | Los idiomas entre los que traduce un modelo de muchos a muchos. Se ignora con `opus-mt` y con un archivo de rutas |
| `ROUTES_FILE` | Vacío | Ruta de un archivo JSON | Un catálogo de sus propios modelos y rutas, que sustituye la elección incorporada. Véase [Añadir modelos y rutas propios](page:guides/add-your-own-models-and-routes) |
| `MODEL_DIR` | `/models` en la imagen; `./models` cuando el motor se ejecuta fuera de ella | Ruta de una carpeta | Dónde se guardan los pesos, una carpeta por modelo |

### Capacidad

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_MEMORY_SHARE` | `0.8` | Número decimal entre 0 y 1 | Parte de la memoria del contenedor para la que planifica el motor. Redúzcala si el contenedor se queda sin memoria. El overlay de ejemplo de Kubernetes fija `0.75` |
| `ENGINE_SLOTS` | `0` | Número entero; `0` significa planificado | Bloques que el motor traduce a la vez. Se planifican como los núcleos divididos entre 4, menos cuando la memoria deja a una ranura menos de 256 tokens por lote (en 8 núcleos y 3.5 GiB, 2). Fíjela solo después de medir, y que sea múltiplo de `ENGINE_WORKER_REPLICAS` |
| `ENGINE_THREADS_PER_SLOT` | `0` | Número entero; `0` significa planificado | Hilos de cada ranura. Se planifican como los núcleos divididos entre las ranuras, como máximo 8 (en 8 núcleos, 4; con `ENGINE_SLOTS=4`, 2). Un valor fijado a mano por encima de ese reparto se recorta a él, y el registro lo indica, para que ranuras × hilos nunca superen los núcleos |
| `ENGINE_BATCH_TOKENS` | `0` | Número entero; `0` significa planificado | Tokens por lote, para todos los modelos. Se planifican como la memoria que dejan los pesos repartida entre las ranuras, como máximo el lote de cada modelo: 2048 para OPUS-MT, 1024 para NLLB-200 600M y M2M100 418M, y 512 para los dos más grandes (en 8 núcleos y 3.5 GiB con OPUS-MT, 2048; con `ENGINE_SLOTS=4`, 1280). Un valor fijado a mano se usa tal cual; si las ranuras necesitan con él más que el presupuesto de memoria, el registro lo indica |
| `ENGINE_MAX_ITEMS` | `5000` | Número entero, como mínimo 1 | Máximo de textos o segmentos en una llamada. Manténgala como mínimo en `BLOCK_UNITS` e `IMMEDIATE_MAX_TEXTS` del plano de control |
| `ENGINE_MAX_ITEM_CHARS` | `20000` | Número entero, como mínimo 100 | Máximo de caracteres en un texto o segmento. Manténgala como mínimo en `UNIT_MAX_CHARACTERS` del plano de control |
| `ENGINE_URGENT_WAIT_SECONDS` | `30` | Número entero, como mínimo 0 | Lo más que una llamada urgente (`X-Engine-Priority: urgent`, una traducción inmediata de la API) espera en el motor a su siguiente hueco libre antes de rechazarse con `429`; mientras espera, ninguna otra llamada toma un hueco que se libere |
| `OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `RAYON_NUM_THREADS`, `TOKENIZERS_PARALLELISM` | `1` (`false` en `TOKENIZERS_PARALLELISM`), que define el motor cuando la variable no está definida | Como lo tome cada biblioteca | Las bibliotecas a las que el plan no da hilos usan un solo hilo; los modelos reciben los suyos del plan |

Los valores planificados salen de las mediciones de [Eficiencia del motor](page:studies/engine-efficiency). En 8 núcleos y 3.5 GiB con OPUS-MT el motor planifica 2 ranuras de 4 hilos con lotes de 2048 tokens; véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing).

Al arrancar, el motor limita también a 2 las arenas del asignador de memoria de la biblioteca de C (`MALLOC_ARENA_MAX`) e impide que Intel MKL guarde los búferes que liberan sus hilos (`MKL_DISABLE_FAST_MM=1`), lo que recorta su pico de memoria entre un 30 y un 40 % a la misma velocidad. Si cualquiera de las dos variables ya tiene valor en el entorno, se respeta.

La imagen fija también `PYTHONDONTWRITEBYTECODE=1` y `PYTHONUNBUFFERED=1`; déjelas así.

## Construcción de la imagen del motor

Son argumentos de construcción de `engine/Dockerfile`, que se pasan con `--build-arg`. Deciden qué modelos se incluyen en la imagen.

| Argumento | Valor predeterminado | Qué hace |
|---|---|---|
| `ENGINE_MODEL` | Vacío, que significa `opus-mt` | La elección incorporada cuyos modelos se incluyen en la imagen. La imagen la conserva como su `ENGINE_MODEL` |
| `ENGINE_LANGUAGES` | Vacío, que significa `en,es,fr,it,pt` | Los idiomas de un modelo de muchos a muchos. La imagen los conserva como su `ENGINE_LANGUAGES` |
| `ROUTES_FILE` | Vacío | Un archivo de rutas cuyos modelos se incluyen en la imagen, como ruta dentro de la construcción, por ejemplo `translation_engine/routes.json`. Fije también `ROUTES_FILE` en el entorno del motor |

## Archivo de Docker Compose

Estas las lee el propio Docker Compose, desde el intérprete de órdenes o desde un archivo `.env` junto a `docker-compose.yaml`. No son variables de los procesos.

| Variable | Valor predeterminado | Qué hace |
|---|---|---|
| `POSTGRES_PASSWORD` | Obligatoria | Contraseña del contenedor de PostgreSQL. Debe coincidir con la contraseña de `DATABASE_URL` |
| `RABBITMQ_PASSWORD` | `change-me` | Contraseña del contenedor de RabbitMQ. Debe coincidir con la contraseña de `RABBITMQ_URL` |
| `TRANSLATION_PORT` | `3000` | Puerto de la máquina en el que escucha la API |
| `TRANSLATION_ENGINE_MEMORY` | `8g` | Límite de memoria del contenedor del motor, a partir del cual el motor planifica sus ranuras |
| `TRANSLATION_ENGINE_MODEL` | Vacío, que significa `opus-mt` | Se pasa a la construcción de la imagen del motor como `ENGINE_MODEL`, mediante `docker compose build engine` |
| `TRANSLATION_ENGINE_LANGUAGES` | Vacío, que significa `en,es,fr,it,pt` | Se pasa a la construcción de la imagen del motor como `ENGINE_LANGUAGES` |
| `TRANSLATION_IMAGE` | `ghcr.io/didactika/translation-service:1.0.0` | Imagen de los cuatro procesos |
| `TRANSLATION_MIGRATE_IMAGE` | `ghcr.io/didactika/translation-service:1.0.0-migrate` | Imagen que aplica las migraciones de la base de datos |
| `TRANSLATION_ENGINE_IMAGE` | `ghcr.io/didactika/translation-service-engine:1.0.0` | Imagen del motor. Dele otro nombre cuando construya el motor con otro modelo |
| `TRANSLATION_ENV_FILE` | `./translation-service.env` | Archivo con las variables del plano de control |
| `TRANSLATION_ENGINE_ENV_FILE` | `./engine.env` | Archivo con las variables del motor |

El archivo de Compose fija además `ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token` para el motor, y monta la carpeta `secrets` en modo de solo lectura en `/run/secrets/translation-service` en todos los contenedores.

## Kubernetes

| Origen | Variables |
|---|---|
| Config map `translation-service-config` de la base | `SERVICE_ENVIRONMENT=production`, `APP_PORT=3000`, `AUTH_KEYS_FILE=/run/secrets/translation-service/keys.json`, `ENGINE_URL=http://translation-service-engine:8091`, `ENGINE_TOKEN_FILE=/run/secrets/translation-service-engine/token`, `EVENT_NAMESPACE=translation`, `EVENT_EXCHANGE=events`, `ORDER_QUEUE=translation.orders` |
| El mismo config map, en el overlay de ejemplo | `PUBLIC_BASE_URL`, `EVENTS_ENABLED=true`, `TRUST_PROXY=true`, `WORKER_CONCURRENCY=1`, que coincide con la única ranura que planifica el motor con su límite de 4 núcleos y el modelo predeterminado |
| Secreto `translation-service-env` | `DATABASE_URL`, `RABBITMQ_URL` |
| Config map `translation-service-engine-config` | `ENGINE_MEMORY_SHARE=0.8` en la base, `0.75` en el overlay de ejemplo |
| El deployment del motor | `ENGINE_TOKEN_FILE=/run/secrets/translation-service-engine/token` |

## La configuración mínima

Para la API y un `worker`, sin eventos:

```bash
DATABASE_URL=postgresql://translation:change-me@postgres:5432/translation
PUBLIC_BASE_URL=https://translation.example.org
AUTH_KEYS_FILE=/run/secrets/translation-service/keys.json
ENGINE_URL=http://engine:8091
ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token
EVENTS_ENABLED=false
```

Para el motor:

```bash
ENGINE_TOKEN_FILE=/run/secrets/translation-service/engine-token
```
