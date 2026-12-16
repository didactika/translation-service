---
title: Bloques y capacidad
summary: Cómo se corta en bloques el trabajo de una solicitud, cómo decide el motor cuántos bloques traduce a la vez, qué ocurre cuando está lleno y cómo ajustar los workers a él.
order: 50
---

Dos cosas determinan la rapidez con que traduce el servicio: cómo se corta el trabajo y cuánto de ese trabajo ejecuta el motor al mismo tiempo. Esta página explica ambas y los ajustes que las controlan.

## Bloques

Un *bloque* es un grupo de fragmentos de una solicitud, para un idioma de destino y todos en el mismo idioma de origen, que el motor traduce en una sola llamada. El plan de una solicitud corta los fragmentos que hay que traducir en bloques de como máximo `BLOCK_UNITS` fragmentos (200 por defecto, de 1 a 5000).

| Tipo de contenido | Cómo se forman los bloques |
|---|---|
| Segmentos | Secuencias de segmentos consecutivos en el mismo idioma, en su orden. Un bloque se corta después de un segmento que termina una frase cuando hay uno en su último quinto, de modo que el motor recibe frases completas |
| Textos sueltos y documentos | Los fragmentos de cada idioma juntos, sea cual sea su orden |

| Propiedad | Por qué importa |
|---|---|
| Cada bloque es independiente | Los bloques se ejecutan en cualquier orden, en cualquier worker y varios a la vez |
| Cada bloque se guarda por separado | Una caída repite solo los bloques que estaban en ejecución |
| Un bloque tiene un solo idioma de origen y un solo idioma de destino | El motor necesita una sola ruta para traducirlo |

Un `BLOCK_UNITS` menor da más trabajos y más pequeños: se repite menos trabajo tras una caída y el trabajo se reparte entre más ranuras, a costa de más llamadas al motor. Uno mayor hace lo contrario. En los segmentos, un bloque de unos cientos de segmentos da al motor margen para unirlos en frases completas. Dentro del motor, bloques de 100, 200 y 400 segmentos tradujeron tantas palabras por segundo; un bloque más pequeño tardó menos y usó menos memoria, y una solicitud nueva obtuvo antes una ranura, porque las ranuras se liberan al final de cada bloque.

El avance de un idioma de destino se cuenta en bloques: `blocks.done` de `blocks.total`.

## Ranuras

El motor no acepta todas las llamadas que recibe. Tiene un número fijo de *ranuras*; una ranura es el derecho a traducir un bloque en un momento dado. Una llamada que encuentra una ranura libre la ocupa y la devuelve al terminar.

Cada ranura necesita núcleos de procesador y memoria:

- trabaja con un equipo de *hilos*, los núcleos de procesador que usa una traducción al mismo tiempo;
- necesita memoria propia mientras traduce, además de la memoria que los pesos de los modelos ocupan una sola vez.

## Lotes

Dentro de una llamada, el motor no entrega los textos al modelo uno a uno. Los agrupa en *lotes*, que pasan juntos por el modelo. El tamaño de un lote se cuenta en *tokens*, los trozos de palabras que lee un modelo: como máximo 2048 tokens para OPUS-MT, 1024 para NLLB-200 600M y M2M100 418M, y 512 para NLLB-200 1.3B y M2M100 1.2B, y menos cuando la memoria del contenedor no admite todas las ranuras con un lote tan grande. `ENGINE_BATCH_TOKENS` fija un mismo valor para todos los modelos.

Los lotes más grandes son más rápidos y ocupan más memoria: cada token de un lote en curso retiene memoria hasta que el lote termina, porque el modelo mantiene cuatro hipótesis de cada frase con sus cachés. En el [estudio sobre workers y lotes](page:studies/workers-and-batches), un conjunto de prueba en español de 791 segmentos con tiempos que abarcan una hora (9,163 palabras) traducida a cuatro idiomas en 8 núcleos de la máquina de pruebas, con una traducción de 8 hilos, tardó 108.4 segundos con lotes de 2048 tokens y 216.9 segundos con lotes de 512, y la memoria máxima pasó de 2.23 GB a 1.06 GB. [Eficiencia del motor](page:studies/engine-efficiency) midió la memoria por token de cada modelo dentro del motor.

## Cómo planifica el motor su capacidad

Al arrancar, el motor mide los núcleos de procesador y la memoria que su contenedor puede usar, y planifica a partir de ellos:

| Valor | Cómo se planifica |
|---|---|
| Núcleos | El límite de procesador del contenedor (su cuota de CPU), o todos los núcleos de la máquina cuando no tiene ninguno |
| Memoria | El límite de memoria del contenedor, o toda la memoria de la máquina cuando no tiene ninguno |
| Presupuesto de memoria | Memoria × `ENGINE_MEMORY_SHARE` (0.8 por defecto) |
| Hilos con los que se planifican las ranuras | 4, o el número de núcleos cuando hay menos de 4 |
| Ranuras | Núcleos divididos entre los hilos con los que se planifica, una menos mientras a cada ranura le tocarían menos de 256 tokens por lote, y como mínimo 1 |
| Tokens por lote | (Presupuesto − memoria de todos los modelos una vez cargados) dividido entre las ranuras y entre la memoria por token del modelo que más necesita, en pasos de 64, como máximo el lote de cada modelo |
| Hilos por ranura | Los núcleos divididos entre las ranuras, como máximo 8: las ranuras se reparten todos los núcleos, también cuando `ENGINE_SLOTS` las fija |

Las cifras de memoria de cada modelo proceden de la biblioteca del motor, medidas dentro de él (véase [Eficiencia del motor](page:studies/engine-efficiency)) con un margen:

| Modelo | Cargado una vez | Por token de un lote en curso | Lote máximo |
|---|---|---|---|
| OPUS-MT, dos modelos | 384 MiB cada uno, 768 MiB en total | 400 KiB | 2048 tokens |
| NLLB-200 600M | 896 MiB | 1024 KiB | 1024 tokens |
| NLLB-200 1.3B | 1664 MiB | 1536 KiB | 512 tokens |
| M2M100 418M | 640 MiB | 800 KiB | 1024 tokens |
| M2M100 1.2B | 1408 MiB | 1536 KiB | 512 tokens |

Un ejemplo con el modelo predeterminado en un contenedor limitado a 8 núcleos y 3.5 GiB (3584 MiB), el contenedor de producción:

```text
budget           = 3584 MiB × 0.8                      = 2867 MiB
slots            = 8 cores / 4 threads                 = 2
tokens per batch = (2867 − 768) MiB / (2 × 400 KiB)    = 2687, at most the 2048 of OPUS-MT = 2048
threads per slot = 8 / 2                               = 4
planned peak     = 768 MiB + 2 × 2048 × 400 KiB        = 2368 MiB
```

Con `ENGINE_SLOTS=4` en el mismo contenedor, cada ranura recibe 2 hilos y 1280 tokens por lote (pico planificado de 2768 MiB); con `ENGINE_SLOTS=8`, 1 hilo y 640 tokens.

### Adónde van los hilos

Cada hilo con el que calcula el motor se cuenta contra los núcleos: `ranuras × hilos por ranura` se mantiene dentro de ellos. Cada modelo mantiene un equipo con los hilos de una ranura por cada ranura (`inter_threads` e `intra_threads` de CTranslate2). Una llamada corta ella misma sus frases en lotes de longitud parecida y los entrega a su modelo uno tras otro, así que usa un solo equipo a la vez: usen las llamadas los modelos que usen, el motor nunca calcula con más equipos que ranuras tiene. Los tokenizadores, la aritmética de NumPy y OpenMP sin configurar usan un solo hilo.

En el mismo contenedor de 8 núcleos y 3.5 GiB, el motor planifica:

```text
slots            = 2
threads per slot = 8 / 2                         = 4
threads          = 2 × 4                         = 8 of 8 cores
```

Cada modelo tiene entonces 2 equipos de 4 hilos, y como máximo 2 llamadas, un equipo cada una, calculan a la vez. La primera línea del registro del motor dice lo mismo, con la memoria que planifica para su pico y los asignadores que fijó:

```text
[engine] 8 cores, 3.5 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1
```

Cada modelo mantiene sus equipos para cada ranura, así que con dos modelos el motor tiene el doble de hilos de los que usa para calcular. Esperan sin girar en vacío cuando termina un lote (el motor en reposo usó entre 0.02 y 0.05 núcleos), pero OpenMP los cuenta: en un contenedor restringido a un conjunto de núcleos (`--cpuset-cpus`, o el gestor de CPU estático de Kubernetes), más hilos que esos núcleos hacen que OpenMP deje de esperar activamente entre los pasos de un lote, y el motor usó 4.8 de sus 8 núcleos en lugar de 7.7. Un contenedor limitado por una cuota de CPU, como en producción, no tiene este problema. El motor avisa al arrancar cuando sus modelos tienen más hilos que los procesadores que ve. Véase [Eficiencia del motor](page:studies/engine-efficiency).

`GET /v1/operations/engine` muestra el plan en uso. Con 16 núcleos y un presupuesto de 12 GiB:

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 4,
  "threads_per_slot": 4,
  "thread_budget": { "slots": 16, "total": 16, "cores": 16 },
  "batch_size": 2048,
  "memory_budget_bytes": 12884901888,
  "model": "opus-mt",
  "languages": ["en", "es", "fr", "it", "pt"],
  "models": ["from_romance", "to_romance"]
}
```

`batch_size` es el lote en tokens; `thread_budget` indica los hilos de las ranuras y su total frente a los núcleos; `model` es el valor de `ENGINE_MODEL`, o `null` cuando un archivo de rutas indica los modelos.

### Fijar el plan a mano

Tres variables del motor sustituyen los valores planificados. `0`, el valor predeterminado, significa «planificarlo».

| Variable | Sustituye |
|---|---|
| `ENGINE_SLOTS` | El número de ranuras |
| `ENGINE_THREADS_PER_SLOT` | Los hilos de cada ranura, recortados a los núcleos divididos entre las ranuras cuando no caben; el registro lo indica |
| `ENGINE_BATCH_TOKENS` | El lote de tokens de todos los modelos |

Un valor fijado a mano se usa tal cual. Cuando las ranuras y el lote fijados a mano necesitan más que el presupuesto de memoria, el registro lo indica (`more than the budget … lower ENGINE_SLOTS or ENGINE_BATCH_TOKENS`). Con solo `ENGINE_SLOTS`, los tokens por lote se siguen planificando a partir de la memoria. [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) explica cuándo fijarlos y da los valores que midió el estudio.

## Cuando el motor está lleno

Una llamada que no encuentra ninguna ranura libre no se pone en cola dentro del motor. El motor responde de inmediato con `429` y la cabecera `Retry-After: 2`, que indica en cuántos segundos reintentar.

- Un bloque vuelve a la cola durante ese tiempo más un añadido aleatorio de hasta la mitad de él, para que los bloques en espera no vuelvan todos en el mismo instante. Esta espera no cuenta como intento: un bloque puede esperar una ranura libre tantas veces como haga falta y nunca falla por ello. Si el motor no indica cuánto esperar, el bloque espera `ENGINE_BUSY_RETRY_MS` (2000 ms).
- `POST /v1/translate` responde `503 engine_busy`, y quien llama lo vuelve a intentar unos segundos después.

Como el motor rechaza en lugar de poner en cola, su uso de memoria tiene un techo. El trabajo espera en la cola de la base de datos, nunca en la memoria del motor.

> [!NOTE]
> Este `429` viaja entre el plano de control y el motor, dentro del servicio. Un solicitante nunca lo ve. El `429` que un solicitante puede ver es `rate_limited`, el límite de peticiones por minuto de la API.

## Workers y ranuras

Un worker ejecuta hasta `WORKER_CONCURRENCY` bloques a la vez (8 por defecto) y hasta `WORKER_PLAN_CONCURRENCY` planes (2 por defecto). Cada bloque es una llamada que necesita una ranura.

| Los workers piden | Efecto |
|---|---|
| Menos bloques que ranuras hay | Quedan ranuras libres: el motor podría hacer más |
| Aproximadamente tantos bloques como ranuras hay | El motor se usa por completo y se rechaza poco trabajo |
| Muchos más bloques que ranuras hay | No se rompe nada, pero el motor rechaza muchas llamadas y los bloques pasan el tiempo esperando y volviendo a pedir |

La regla es: deje `WORKER_CONCURRENCY=0` y fije `ENGINE_WORKER_REPLICAS` en el número de workers. Así cada worker envía al motor como mucho sus ranuras divididas entre los workers, redondeando hacia abajo, y ejecuta el doble de bloques, para que una ranura nunca espere mientras un bloque lee o escribe en la base de datos. Mantenga las ranuras como múltiplo de los workers: con 4 ranuras y 3 workers cada uno envía 1 y una ranura queda ociosa, y con 2 ranuras y 3 workers sobra una llamada que se rechaza; el worker lo escribe en su registro en ambos casos. Las llamadas de `POST /v1/translate` usan las mismas ranuras, por delante de cualquier bloque.

## Reparto de las ranuras entre solicitudes

Si no, los bloques de una solicitud grande podrían ocupar todas las ranuras mientras otras solicitudes esperan. El worker reparte las ranuras: con S ranuras y N solicitudes que tienen bloques en marcha o listos para empezar, cada solicitud puede tener a la vez como mucho `ceil(S / N)` llamadas en el motor, es decir, el doble de bloques en marcha en los workers. El reparto cuenta solicitudes, no idiomas de destino: una solicitud a cinco idiomas es un solo trabajo para quien la pidió, y contar sus idiomas le daría cinco veces la parte de una solicitud a un idioma.

Dentro de esa parte, los bloques se toman en el orden de siempre: una solicitud pedida a través de la API antes que las órdenes del bus, después `high`, `normal`, `low`, y después la más antigua. Entre solicitudes de la misma prioridad, cada solicitud recibe su primer bloque antes de que ninguna reciba el segundo, así que una solicitud que llega mientras se ejecuta una larga empieza en la siguiente ranura libre.

| Ranuras | Solicitudes con bloques | Llamadas en el motor por solicitud, como mucho | Bloques en marcha, primero la solicitud más antigua |
|---|---|---|---|
| 2 | 1 | 2 | 4 |
| 2 | 2 | 1 | 2 y 2 |
| 2 | 3 | 1 | 2, 1 y 1 |
| 4 | 3 | 2 | 3, 3 y 2 |
| 8 | 3 | 3 | 6, 5 y 5 |

Entre todos, los workers ejecutan como mucho el doble de bloques que ranuras tiene el motor; cuando las partes suman más, cada solicitud recibe un bloque antes de que ninguna reciba otro, y las más antiguas van primero.

Una solicitud que ya no tiene bloques deja su parte a las demás de inmediato. `WORKER_BLOCKS_PER_REQUEST` sustituye el reparto por un número fijo de bloques por solicitud a la vez; `0`, el valor predeterminado, es el reparto.

## Límites de una llamada al motor

| Variable del motor | Valor predeterminado | Límite |
|---|---|---|
| `ENGINE_MAX_ITEMS` | `5000` | Máximo de textos o segmentos en una llamada |
| `ENGINE_MAX_ITEM_CHARS` | `20000` | Máximo de caracteres en un texto o segmento |

El motor rechaza también una llamada cuyo cuerpo supere los 32 MiB. Una llamada que supera un límite recibe `400 invalid_request`, que el bloque trata como un fallo del motor: lo reintenta hasta agotar los intentos y, después, su idioma falla con `engine_unavailable`. Mantenga `BLOCK_UNITS` e `IMMEDIATE_MAX_TEXTS` como máximo en `ENGINE_MAX_ITEMS`, y `UNIT_MAX_CHARACTERS` como máximo en `ENGINE_MAX_ITEM_CHARS`; los valores predeterminados ya lo cumplen.
