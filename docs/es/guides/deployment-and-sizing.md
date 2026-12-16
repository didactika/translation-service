---
title: Despliegue y dimensionamiento
summary: Cuántos procesos de cada tipo ejecutar, cuántos núcleos y cuánta memoria darles, cómo se relacionan los ajustes entre sí y con las cifras del estudio, y qué conviene saber sobre Docker Compose, Kubernetes, las políticas de red y las actualizaciones.
order: 110
---

Esta guía dimensiona un despliegue. El motor es quien traduce, así que la mayor parte del dimensionamiento trata del motor y de ajustar los workers a él. [Bloques y capacidad](page:concepts/blocks-and-capacity) explica los términos que se usan aquí.

## Cuántos procesos

| Proceso | Cuántos | Notas |
|---|---|---|
| `api` | 2 o más | No guarda estado. La base de Kubernetes ejecuta 2, con un presupuesto de interrupción que mantiene al menos 1 |
| `worker` | 1 o más | Cada worker toma trabajos de la cola compartida; nunca toman dos el mismo trabajo. Añada workers cuando uno no consiga mantener ocupado el motor |
| `subscriber` | 1, solo con órdenes | No hace falta cuando todo se pide a través de la API |
| `publisher` | 1, solo con eventos | No hace falta con `EVENTS_ENABLED=false` |
| Motor | 1 | La base de Kubernetes ejecuta uno, que se sustituye de una sola vez en cada actualización |
| Migración | Una vez por versión | Antes de que arranquen los procesos nuevos |

## Recursos

La base de Kubernetes pide estos recursos:

| Contenedor | Procesador pedido | Límite de procesador | Memoria pedida | Límite de memoria |
|---|---|---|---|---|
| `api` | 0.1 núcleos | Ninguno | 192 MiB | 512 MiB |
| `worker` | 0.1 núcleos | Ninguno | 256 MiB | 768 MiB |
| `subscriber` | 0.05 núcleos | Ninguno | 128 MiB | 256 MiB |
| `publisher` | 0.05 núcleos | Ninguno | 128 MiB | 256 MiB |
| `migrate` | 0.05 núcleos | Ninguno | 128 MiB | 512 MiB |
| Motor | 4 núcleos | 4 núcleos | 6 GiB | 8 GiB, y un espacio temporal de 1 GiB |

Con su límite de 4 núcleos, el motor planifica a partir de 4 núcleos: con el modelo predeterminado, 1 ranura de 4 hilos. El overlay de ejemplo deja `WORKER_CONCURRENCY=0`, así que el worker envía tantos bloques a la vez como ranuras tiene el motor, sea cual sea el límite que le dé.

Los procesos del plano de control necesitan poco. El repositorio los midió en una estación de trabajo con 32 núcleos y 24 GiB de memoria para Docker, con PostgreSQL 17 y el motor ejecutando su modelo sin pesos (`ENGINE_MODEL=fake`), para que solo contara el trabajo del servicio alrededor del modelo: 40 solicitudes pedidas a la vez, cada una de 500 segmentos con tiempos a tres idiomas, con una API, un worker (`WORKER_CONCURRENCY=4`, `BLOCK_UNITS=50`) y un motor.

| Cifra | Valor |
|---|---|
| Las 40 solicitudes aceptadas | 682 ms |
| Las 40 completadas: planes, 1,200 bloques, 120 ensamblajes y sus eventos | 47 s |
| Traducciones de segmentos por segundo, sin el modelo | unas 1,275 |
| Memoria de la API, el worker y el motor después de la ejecución | 104 MiB, 198 MiB, 24 MiB |

Con modelos reales, la velocidad es la de los modelos en los núcleos que tiene el motor; el servicio añade unos pocos milisegundos por bloque. El motor necesita los núcleos y la memoria de sus modelos.

Para repetir la medición en su máquina, arranque el servicio y ejecute la prueba de rendimiento del repositorio:

```bash
docker compose -f etc/compose/docker-compose.yaml up -d          # or any deployment
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… COUNT=40 SEGMENTS=500 TARGETS=en,fr,pt \
  node tools/bench.mjs
```

Muestra cuánto tardaron las solicitudes en aceptarse y en completarse, y las traducciones de segmentos por segundo. `GET /v1/operations/metrics` da el tiempo medio de cada llamada al motor, y `GET /v1/operations/engine`, sus ranuras.

## Cómo se relacionan las cifras

```text
cores of the engine   ──►  threads per slot (4)  ──►  slots
memory of the engine  ──►  budget × 0.8 − models  ──►  tokens per batch = room ÷ (slots × memory per token)
slots ÷ ENGINE_WORKER_REPLICAS = calls each worker sends at once (keep it a whole number)
```

1. **Dé al motor un límite de procesador.** Planifica a partir de la cuota de CPU de su contenedor. Sin ella, como en el archivo de Compose, cuenta todos los núcleos de la máquina y puede planificar más ranuras de las que realmente obtiene. La base de Kubernetes fija un límite de 4 núcleos.
2. **Dele memoria para los modelos y los lotes en curso.** Con el modelo predeterminado: 768 MiB para los dos modelos más 400 KiB por token de cada ranura, divididos entre `ENGINE_MEMORY_SHARE` (0.8). Para 2 ranuras con el lote completo de 2048 tokens, (768 + 2 × 2048 × 0.39) / 0.8 = 2960 MiB; con menos memoria el motor recorta el lote en lugar de quedarse sin ella.
3. **Ajuste los workers a las ranuras.** Deje `WORKER_CONCURRENCY=0` y fije `ENGINE_WORKER_REPLICAS` en el número de workers, con las ranuras como múltiplo de él: cada worker envía las ranuras divididas entre los workers, redondeando hacia abajo. Más solo hace que los bloques esperen una ranura libre; menos deja ranuras ociosas.
4. **Deje margen para `POST /v1/translate`.** Sus llamadas usan las mismas ranuras. Si lo usa mucho, dé al motor una ranura más de las que piden los workers.

`GET /v1/operations/engine` muestra los núcleos, las ranuras, los hilos, el lote y el presupuesto de memoria que ha planificado el motor. La primera línea de su registro da los núcleos, la memoria, las ranuras, los hilos y el lote más grande en tokens.

### Un ejemplo

Un motor con 8 núcleos y 4 GiB, un worker y el modelo predeterminado:

| Valor | Planificado |
|---|---|
| Presupuesto | 4096 MiB × 0.8 = 3276 MiB |
| Hilos por ranura | 4 |
| Ranuras | 8 ÷ 4 = 2 |
| Tokens por lote | (3276 − 768) MiB ÷ (2 × 400 KiB) = 3210, como máximo 2048 |
| Pico planificado | 768 + 2 × 2048 × 400 KiB = 2368 MiB |
| Bloques que el worker envía a la vez | 2, y ejecuta 4 |

## Qué midió el estudio

El [estudio sobre workers y lotes](page:studies/workers-and-batches) tradujo un conjunto de prueba en español de 791 segmentos con tiempos que abarcan una hora (9,163 palabras) al portugués, el francés, el italiano y el inglés en 8 núcleos de la máquina de pruebas, un Intel Core i9-14900KF sin tarjeta gráfica, en un contenedor de 4 GB:

| Traducciones a la vez × hilos de cada una | Tokens por lote | Segundos | Memoria máxima |
|---|---|---|---|
| 1 × 8 | 2048 | 108.4 | 2.23 GB |
| 2 × 4 | 2048 | 69.5 | 3.01 GB |
| 2 × 4 | 1024 | 64.4 | 2.27 GB |
| 4 × 2 | 1024 | 46.8 | 3.47 GB |
| 4 × 2 | 512 | 50.6 | 1.94 GB |

Varias traducciones a la vez con pocos hilos cada una son más rápidas que una traducción con muchos hilos, y el tamaño del lote determina la memoria. El punto de trabajo del estudio es de cuatro traducciones a la vez con 2 hilos cada una y lotes de 512 tokens: 50.6 segundos para la hora a cuatro idiomas, con un máximo de 1.94 GB, frente a 108.4 segundos y 2.23 GB para una traducción con 8 hilos. El estudio no recomienda ajustes cuya memoria quede a menos de 1.5 GB del límite del contenedor.

Las tres columnas del estudio corresponden a tres ajustes del motor: las traducciones a la vez son sus ranuras, los hilos de cada una son sus hilos por ranura y los tokens por lote, su lote. Por defecto, en 8 núcleos, el motor planifica 2 ranuras de 4 hilos con lotes de 2048 tokens para OPUS-MT: la fila de 69.5 segundos y 3.01 GB. El motor midió este punto él mismo en [Eficiencia del motor](page:studies/engine-efficiency): sin los ajustes del asignador que ahora aplica, llegó a los 3.5 GiB del contenedor de producción y se detuvo por falta de memoria en 3 de 4 ejecuciones; con ellos su pico fue de 2.0 a 2.6 GiB, y tradujo tantas palabras por segundo como 4 ranuras de 2 hilos u 8 de 1, cada bloque en entre un tercio y la mitad del tiempo.

### Reproducir el punto de trabajo del estudio

Para ejecutar el motor como indica el estudio, en 8 núcleos con el modelo predeterminado:

```bash
ENGINE_SLOTS=4
ENGINE_THREADS_PER_SLOT=2
ENGINE_BATCH_TOKENS=512
```

y, con un worker, deje `WORKER_CONCURRENCY=0`. Los valores fijados a mano se usan tal cual; el registro indica cuándo necesitan más que el presupuesto de memoria. Estos ajustes los midió el estudio, no se midieron dentro de este servicio. Mida en su propia máquina antes de confiar en estas cifras: los núcleos de la máquina de pruebas son más rápidos que los de la máquina para la que planificó el estudio, y son de dos tipos.

## Docker Compose

- El contenedor del motor tiene un límite de memoria de `TRANSLATION_ENGINE_MEMORY` (8 GB por defecto) y ningún límite de procesador: cuenta todos los núcleos de la máquina. Para darle menos, añada un límite de procesador al contenedor o fije `ENGINE_SLOTS` y `ENGINE_THREADS_PER_SLOT` en `engine.env`.
- El `translation-service.env` de ejemplo fija `WORKER_CONCURRENCY=0`: el worker envía tantos bloques como ranuras tiene el motor.
- Para ejecutar más workers: `docker compose up -d --scale worker=2`, y fije `ENGINE_WORKER_REPLICAS=2`, para que entre los dos workers nunca envíen al motor más bloques que ranuras tiene. La API no cuenta: sus llamadas son urgentes.
- Solo la API publica un puerto en la máquina (`TRANSLATION_PORT`, 3000). Ponga delante un proxy inverso con HTTPS.

## Kubernetes

- **Límite de procesador del motor.** La base limita el motor a 4 núcleos y 8 GiB, así que el motor planifica a partir de 4 núcleos. Cambie el límite en su overlay a los núcleos para los que debe planificar el motor.
- **Workers.** El overlay de ejemplo ejecuta un worker con `WORKER_CONCURRENCY=0`, que sigue a las ranuras del motor. Escale el deployment `translation-service-worker` según necesite. La base fija `ENGINE_WORKER_REPLICAS=1`: cada worker envía al motor como mucho sus ranuras divididas entre este valor, redondeando hacia abajo, así que mantenga las ranuras como múltiplo de él. Cámbielo siempre que escale los workers; las réplicas de la API no cuentan, porque sus llamadas son urgentes y van por delante de cualquier bloque.
- **Políticas de red.** La base permite el tráfico hacia la API desde su propio namespace y desde el namespace llamado `ingress`, hacia el motor solo desde la API y los workers, y hacia los demás procesos desde ninguno. Adapte el namespace de su controlador de ingress. Las políticas solo controlan el tráfico entrante: los procesos siguen necesitando llegar a PostgreSQL y, con eventos, a RabbitMQ.
- **Sondas.** La API está lista cuando su base de datos responde (`/health/ready`) y viva mientras se ejecuta (`/health/live`). El motor está listo cuando sus modelos están cargados (`/engine/v1/health`), con hasta diez minutos para arrancar. El `worker`, el `subscriber` y el `publisher` no tienen sonda.
- **Parada.** La base da al `worker` 60 segundos para detenerse, y al motor 120 segundos.

## Actualización

1. Ejecute el job de migración de la versión nueva.
2. Actualice la API: la base sustituye sus pods de uno en uno y nunca tiene menos réplicas de las pedidas.
3. Actualice el `worker`, el `subscriber` y el `publisher`.
4. Actualice el motor. Se sustituye de una sola vez: mientras arranca y carga sus modelos, `POST /v1/translate` responde `503`, y los bloques no encuentran motor y se reintentan, y cada fallo gasta un intento. Con los 10 intentos predeterminados, las esperas de un bloque suman de media unos 8.5 minutos y como máximo unos 17 minutos, lo que cubre la actualización; un bloque que los gasta todos hace fallar su idioma con `engine_unavailable`. Suba `WORKER_MAX_ATTEMPTS` solo si el motor tarda más que eso en volver, por ejemplo en un primer arranque que tiene que obtener sus pesos.

Un `worker` detenido a mitad de un bloque lo deja reservado; otro worker lo toma cuando caduca la reserva, al cabo de cinco minutos, y lo traduce de nuevo.
