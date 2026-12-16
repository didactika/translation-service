---
title: Eficiencia del motor
summary: Cómo usa el propio motor 8 núcleos y 3.5 GiB, medido en un contenedor como el de producción - ranuras e hilos, tokens por lote, asignadores de memoria, espera de OpenMP, memoria de cada modelo, bloques, una ejecución larga y el worker - y los valores por defecto que se derivan.
order: 55
---

El [estudio sobre workers y lotes](page:studies/workers-and-batches) midió OPUS-MT fuera del servicio. Esta página mide el propio motor del servicio tal como se ejecuta en producción: un contenedor limitado a 8 núcleos y 3.5 GiB (3584 MiB) sin swap, en una máquina cuyos otros núcleos ejecutan otras cargas. Responde a cuántas ranuras e hilos ejecutar, con qué tamaño de lote, cuál es la memoria real, si los hilos giran en vacío en reposo y si alguna ranura queda ociosa mientras hay trabajo esperando. El motor cambió como resultado; las dos últimas secciones recogen qué cambió y la configuración que se deriva.

## Cómo se midió

| Elemento | Valor |
|---|---|
| Máquina | Intel Core i9-14900KF, sin tarjeta gráfica, Docker en WSL2; el motor fijado a 8 de sus núcleos de eficiencia (del 20 al 27) mientras otras cargas usaban el resto |
| Contenedor del motor | `--cpus 8 --cpuset-cpus 20-27 --memory 3584m --memory-swap 3584m`, como el pod de producción (límites de 8 núcleos y 3584 MiB) |
| Motor | La imagen del servicio, objetivo `runtime-base`, con los modelos convertidos en un volumen |
| Texto | Segmentos con tiempos inventados, generados a partir de bancos de frases en español, inglés, francés, italiano y portugués: unas 10 palabras por segmento, pausas de vez en cuando, frases que cruzan segmentos |
| Escenarios | **c1**: una solicitud de 800 segmentos en español a 4 idiomas (unas 32,000 palabras que traducir). **c2**: dos solicitudes de 800 segmentos, en inglés y en francés, a 2 idiomas cada una. **c6**: seis solicitudes de 270 segmentos en cinco idiomas de origen, a 2 idiomas cada una |
| Alimentación | Como lo hace el worker: bloques de `BLOCK_UNITS` segmentos (400 salvo que se indique), tantas llamadas a la vez como ranuras tiene el motor, como mucho `ceil(ranuras / solicitudes)` por solicitud, primero la solicitud con menos llamadas |
| Muestreo | Dentro del contenedor, cada 0.25 s: memoria del cgroup y su pico, memoria anónima, memoria residente del motor, hilos, hilos listos para ejecutarse, tiempo de procesador, limitación de la cuota |
| Medidas | Palabras por segundo (palabras de origen de cada bloque traducido, entre el tiempo del escenario); segundos por bloque (mediana); ranuras ocupadas (de `/metrics`, cada 0.1 s); núcleos usados; hilos ejecutables; memoria máxima |

La prueba está en `tools/engine-bench/` del repositorio: `bench.mjs` ejecuta un plan, `table.mjs` imprime los resultados y `plans/` guarda los planes de esta página.

### Hasta dónde fiarse de las cifras

Los otros núcleos de la máquina ejecutaron otras cargas pesadas durante las mediciones. Comparten la memoria y las cachés del procesador, así que el mismo escenario con la misma configuración dio velocidades que difieren hasta el doble entre ejecuciones. Por eso cada configuración de la comparación final se ejecutó en dos rondas, en orden inverso, y las tablas dan la mediana y el intervalo. Las diferencias de menos del 20 % en palabras por segundo no son concluyentes; la memoria, los núcleos usados, los hilos y el tiempo de un bloque se repiten con poca variación.

### Los núcleos de un contenedor fijado no son los de producción

Un contenedor fijado a 8 núcleos (`--cpuset-cpus`) muestra 8 procesadores a OpenMP, la biblioteca con la que calcula CTranslate2. Cada modelo mantiene un equipo de hilos por ranura, así que con los dos modelos de OPUS-MT el motor tiene el doble de hilos de los que usa para calcular. Cuando OpenMP ve más hilos que procesadores, deja de esperar activamente entre los pasos de un lote y duerme sus hilos, como si se hubiera fijado `OMP_WAIT_POLICY=PASSIVE`. El pod de producción tiene una cuota de 8 núcleos pero ningún cpuset: OpenMP ve los 30 procesadores del nodo y sigue esperando activamente.

| Mismo trabajo: español a portugués y francés, 2 ranuras × 4 hilos, 1024 tokens | Núcleos usados | Palabras por segundo |
|---|---|---|
| Los dos modelos de OPUS-MT cargados, contenedor fijado a 8 núcleos | 4.5 a 4.8 | 201 a 431 |
| Solo el modelo que traduce cargado, contenedor fijado a 8 núcleos | 7.7 | 310 |
| Los dos modelos cargados, OpenMP ve 30 procesadores | 7.7 | 323 |
| Solo el modelo que traduce cargado, OpenMP ve 30 procesadores | 7.9 | 776 |

Los núcleos usados se repiten con poca variación; las palabras por segundo de esta tabla salen de ejecuciones sueltas en momentos distintos y varían con las otras cargas de la máquina. Por eso la comparación final muestra a OpenMP 30 procesadores, como en producción, con una pequeña biblioteca cargada antes del motor (`tools/engine-bench/fakecpus.c`) que responde a la consulta de afinidad; el núcleo del sistema sigue manteniendo cada hilo en los núcleos 20 a 27. La primera ronda de mediciones, sin ella, se conserva más abajo porque es lo que obtiene un contenedor fijado.

## Memoria: la configuración de producción se quedaba sin memoria

La configuración de producción, 2 ranuras de 4 hilos con lotes de 2048 tokens (`ENGINE_SLOTS=2`), se quedó sin los 3.5 GiB del contenedor y fue detenida en 3 de las 4 ejecuciones del motor tal como estaba. La ejecución que sobrevivió llegó a 3,520 MiB, el 98 % del límite.

La memoria de una traducción crece con los tokens del lote en curso, pero la mayor parte de lo que retenía el motor era memoria ya liberada que guardaban dos asignadores:

- glibc da a cada hilo que reserva memoria una arena propia, hasta ocho por núcleo, y la memoria liberada en una arena no la usa otra: cada hilo de CTranslate2 conserva el pico de sus propios lotes;
- Intel MKL, dentro de CTranslate2, guarda los búferes que libera cada hilo para ese mismo hilo.

4 ranuras × 2 hilos, 1024 tokens, escenarios c1 y c6, contenedor fijado a 8 núcleos:

| Asignadores | Memoria máxima | Palabras por segundo |
|---|---|---|
| Como estaban | 3,167 a 3,395 MiB | 502 a 744 |
| `MKL_DISABLE_FAST_MM=1` | 2,918 a 3,115 MiB | 666 a 790 |
| `MALLOC_ARENA_MAX=2` | 2,393 a 2,684 MiB | 711 a 772 |
| Ambos | 1,869 a 2,271 MiB | 656 a 755 |

Los dos juntos recortan el pico entre un 33 y un 41 % a la misma velocidad. El motor los fija ahora él mismo al arrancar, antes de cargar ningún modelo (véase [Variables de entorno](page:reference/environment-variables)). Con ellos, la configuración de producción llegó a entre 1,981 y 2,681 MiB en 12 ejecuciones, sin ser detenida.

## Memoria de cada modelo

Cada modelo se cargó solo, con 2 ranuras de 4 hilos y los nuevos asignadores, y tradujo 800 segmentos en español a portugués y francés con lotes de 512 y de 1024 tokens. La memoria una vez cargado es la memoria anónima del contenedor en reposo; la memoria por token es el crecimiento de la memoria anónima dividido entre los tokens de los lotes en curso (2 ranuras × el lote).

| `ENGINE_MODEL` | Cargado | Por token en curso | Palabras por segundo, 512 / 1024 tokens | Tiempo de carga |
|---|---|---|---|---|
| `opus-mt` (dos modelos) | 673 a 683 MiB | 0.26 a 0.29 MiB | 157 / 201 | 2.6 s |
| `opus-mt`, un solo modelo | 314 MiB | 0.33 MiB | — / 310 | 2.1 s |
| `nllb-200-600m` | 843 a 853 MiB | 0.97 a 0.99 MiB | 224 / 137 | 2.3 a 3.4 s |
| `m2m100-418m` | 600 a 603 MiB | 0.69 a 0.77 MiB | 151 / 165 | 2.7 a 3.2 s |
| `nllb-200-1.3b` | 1,584 a 1,601 MiB | 1.48 MiB | 82 / detenido | 3.2 a 5.7 s |
| `m2m100-1.2b` | 1,313 a 1,317 MiB | 1.43 MiB | 68 / detenido | 2.1 a 4.5 s |

Con todos los escenarios, los dos modelos de OPUS-MT en uso y 4 ranuras, la memoria por token llegó a 0.39 MiB. La biblioteca del motor da ahora a cada modelo la memoria que ocupa una vez cargado y la memoria por token, con un margen (400 KiB para OPUS-MT, 1024 KiB para NLLB-200 600M, 800 KiB para M2M100 418M, 1536 KiB para los dos más grandes), y el motor planifica sus tokens por lote a partir de ellas: los dos modelos más grandes con lotes de 1024 tokens fueron detenidos en 3.5 GiB, y el motor ya no los planifica así.

La caché de páginas de los pesos cuenta en la memoria del cgroup (hasta 3.5 GiB justo después de cargar NLLB-200 1.3B), pero se devuelve cuando hace falta; solo la memoria anónima hace que se detenga un contenedor.

Cada modelo se carga una vez, al arrancar el motor, y nunca se descarga: no hay caché de modelos y no se carga ni descarga nada cuando cambian las rutas en uso.

## Hilos en reposo y trabajando

| Medida | Valor |
|---|---|
| Núcleos usados por el motor en reposo tras cargar | 0.02 a 0.05 |
| Núcleos usados en los 5 segundos tras acabar un escenario | 0 a 0.05 |
| Hilos listos para ejecutarse en reposo | 0 a 0.07 de media |
| Hilos listos para ejecutarse mientras traduce, OpenMP ve 30 procesadores | 7.6 a 7.9, para 8 núcleos |
| Hilos del motor | 7 a 25, según las ranuras y los modelos |
| `OMP_WAIT_POLICY=PASSIVE` (4 × 2, 1024 tokens) | 374 a 402 palabras por segundo frente a 502 a 744 sin ella: entre un 40 y un 50 % más lento |

Los hilos de CTranslate2 no giran en vacío cuando termina un lote, así que un motor en reposo no añade nada a la carga del nodo; mientras traduce, los hilos listos para ejecutarse coinciden con sus 8 núcleos. Esperar pasivamente entre los pasos de un lote, como hace `OMP_WAIT_POLICY=PASSIVE`, lo hace mucho más lento: el motor deja OpenMP como está.

## Ranuras e hilos

Cada configuración se ejecutó en dos rondas en orden inverso con los tres escenarios, y 2 × 4, 4 × 2 y 8 × 1 en tres rondas más de c2 y c6, alternando su orden: 12 ejecuciones cada una, 6 para 1 × 8. OpenMP ve 30 procesadores, los nuevos asignadores, bloques de 400 segmentos; los tokens por lote son los que planifica el motor para 3.5 GiB.

| Ranuras × hilos | Tokens por lote | Palabras por segundo, mediana (intervalo) | Segundos por bloque, mediana | Memoria máxima | Núcleos usados | Detenido |
|---|---|---|---|---|---|---|
| 2 × 4, como estaba (asignadores antiguos) | 2048 | 505 (365 a 645), antes de ser detenido | 16.6 | 3,584 MiB | 7.7 a 7.9 | En las dos rondas, en el segundo escenario |
| 2 × 4 | 2048 | 606 (505 a 863) | 10.4 | 2,681 MiB | 7.7 a 7.9 | No |
| 4 × 2 | 1280 | 660 (468 a 847) | 18.0 | 2,830 MiB | 7.6 a 7.9 | No |
| 8 × 1 | 640 | 689 (564 a 850) | 35.6 | 2,923 MiB | 6.0 a 7.8 | No |
| 1 × 8 | 2048 | 318 (218 a 511) | 7.9 | 1,444 MiB | 7.5 a 7.8 | No |

Por escenario, las medianas de 2 × 4, 4 × 2 y 8 × 1 fueron 579, 556 y 723 palabras por segundo en c1, 690, 682 y 819 en c2, y 612, 677 y 659 en c6.

- **Una ranura de 8 hilos** se queda atrás en rendimiento: la mitad que las demás.
- **2 × 4, 4 × 2 y 8 × 1** traducen a menos de un 14 % unas de otras, menos que el ruido de la máquina; 8 × 1 fue la primera en dos de los tres escenarios. 2 × 4 entrega cada bloque en la mitad de tiempo que 4 × 2 y en un tercio del de 8 × 1, con la menor memoria de las tres, y cada traducción de `POST /v1/translate` se ejecuta con 4 hilos. En una máquina donde 8 × 1 resulte más rápida, `ENGINE_SLOTS=8` la usa; el motor planifica entonces 1 hilo y 640 tokens por ranura.
- **Fijado a 8 núcleos** (la primera ronda, más abajo), 2 × 4 usó solo 5 núcleos y 1 × 8 solo 3.5, así que 4 × 2 y 8 × 1 parecían más rápidas. Eso se debe a que OpenMP ve menos procesadores que hilos, no a las configuraciones.

Por eso el motor sigue planificando 2 ranuras de 4 hilos en 8 núcleos, ahora con el lote planificado a partir de la memoria.

### Primera ronda: contenedor fijado a 8 núcleos, asignadores antiguos

| Ranuras × hilos | 2048 tokens | 1024 tokens | 512 tokens |
|---|---|---|---|
| 1 × 8 | 205 palabras/s, 2,368 MiB, 3.5 núcleos | 162 palabras/s, 1,556 MiB | 109 palabras/s, 1,117 MiB |
| 2 × 4 | 427 palabras/s, 3,520 MiB, 5.3 núcleos; detenido en otra ejecución | 407 palabras/s, 2,153 MiB | 327 palabras/s, 1,426 MiB |
| 4 × 2 | Detenido (3,572 MiB) | 643 palabras/s, 3,440 MiB, 6.7 núcleos | 356 palabras/s, 2,220 MiB |
| 8 × 1 | Detenido (3,584 MiB) | Detenido (3,575 MiB) | 882 palabras/s, 3,454 MiB, 7.5 núcleos |

Medianas de los tres escenarios. En esta ronda los lotes más grandes fueron más rápidos con cualquier número de ranuras, y la memoria creció con los tokens en curso (ranuras × lote) hasta que se detuvo el contenedor.

## Bloques

El plan por defecto (2 ranuras × 4 hilos, 2048 tokens) con bloques de 100, 200 y 400 segmentos, en tres rondas de orden alterno y una ronda anterior que también ejecutó c6, con OpenMP viendo 30 procesadores; los tiempos y la memoria incluyen c6. **c1, un idioma** es la solicitud de c1 solo a inglés: 800 segmentos, de 2 a 9 bloques.

| `BLOCK_UNITS` | Palabras por segundo, mediana (intervalo), c1 y c1 un idioma | Segundos por bloque, mediana | Bloque más largo | Memoria máxima | Ranuras ocupadas |
|---|---|---|---|---|---|
| 100 | 566 (522 a 679) | 2.9 a 3.4 | 4.6 s | 1,349 a 1,798 MiB | 95 a 99 % |
| 200 | 579 (503 a 820) | 6.2 a 7.3 | 13.6 s | 1,811 a 2,011 MiB | 97 a 98 % |
| 400 | 562 (244 a 664) | 12.9 a 14.2 | 32.1 s | 1,858 a 2,077 MiB | 96 a 99 % |

Las palabras por segundo no dependen del tamaño del bloque: un bloque de 200 segmentos sigue llenando los lotes del motor (un bloque de 400 da dos lotes de 2048 tokens y uno menor; uno de 200, un lote completo y uno pequeño). Lo que cambia es el tiempo de un bloque, y con él lo pronto que se libera una ranura para otra solicitud, lo que se repite tras una caída y la memoria. El valor por defecto de `BLOCK_UNITS` pasa de 400 a 200: la misma velocidad, cada bloque en la mitad de tiempo y algo menos de memoria, a cambio del doble de llamadas al motor, que cuestan milisegundos cada una.

## Una ejecución larga

El escenario c6 se ejecutó 10 veces seguidas con el plan por defecto (2 ranuras × 4 hilos, 2048 tokens), 10 minutos y unas 320,000 palabras, con OpenMP viendo 30 procesadores.

| Ronda | Palabras por segundo | Pico de memoria anónima | Memoria anónima 5 s después de la ronda |
|---|---|---|---|
| 1 | 393 | 2,329 MiB | 1,879 MiB |
| 2 | 763 | 2,300 MiB | 1,529 MiB |
| 3 | 561 | 2,366 MiB | 1,579 MiB |
| 4 | 489 | 2,438 MiB | 1,570 MiB |
| 5 | 445 | 2,334 MiB | 1,649 MiB |
| 6 | 464 | 2,285 MiB | 1,591 MiB |
| 7 | 509 | 2,367 MiB | 1,606 MiB |
| 8 | 523 | 2,332 MiB | 2,057 MiB |
| 9 | 527 | 2,393 MiB | 1,865 MiB |
| 10 | 749 | 2,369 MiB | 1,876 MiB |

El pico de cada ronda se mantiene entre 2,285 y 2,438 MiB, y el pico del contenedor entre 2,429 y 2,511 MiB: la memoria no crece de una ronda a otra. Tras una ronda el motor conserva entre 1.5 y 2.1 GiB de la memoria que usó, frente a 674 MiB justo después de cargar, y la vuelve a usar en la ronda siguiente. Los hilos del motor se mantuvieron entre 21 y 25.

## El worker

| Pregunta | Medido |
|---|---|
| Llamadas en curso | Tantas como ranuras: las ranuras estuvieron ocupadas entre el 95 y el 99 % del tiempo con 2 y 4 ranuras, y entre el 78 y el 97 % con 8, donde los 12 bloques de c6 no llenan 8 ranuras dos veces |
| Una ranura ociosa mientras hay bloques esperando | De 0 a 5 segundos por escenario de 40 a 140 segundos, el tiempo entre la respuesta de un bloque y la siguiente llamada; con 8 ranuras, hasta 5 segundos |
| Llamadas rechazadas (`429`) | Ninguna: la puerta del worker nunca envía más llamadas que ranuras |

El worker envía al motor sus ranuras divididas entre `ENGINE_WORKER_REPLICAS`, redondeando hacia abajo. Con 4 ranuras y 3 réplicas cada una envía una llamada y una ranura queda ociosa todo el tiempo; con 2 ranuras y 3 réplicas, sobra una llamada que se rechaza. El worker avisa ahora de ambos casos en su registro. Mantenga las ranuras como múltiplo de las réplicas.

## Qué cambió

| Antes | Ahora | Por qué |
|---|---|---|
| Los asignadores guardaban memoria liberada por hilo | El motor fija `MALLOC_ARENA_MAX=2` y `MKL_DISABLE_FAST_MM=1` antes de cargar ningún modelo | La configuración de producción se detuvo en 3 de 4 ejecuciones; ahora su pico es de 2.0 a 2.6 GiB a la misma velocidad |
| Ranuras limitadas por una memoria por ranura que ignoraba el lote (512 MiB para OPUS-MT) | Tokens por lote limitados por la memoria por token medida para cada modelo; una ranura menos mientras a una ranura le tocarían menos de 256 tokens | La memoria sigue a los tokens en curso, no a las ranuras |
| Memoria de OPUS-MT planificada en 1,536 MiB | 768 MiB, medidos 673 a 683 MiB | Los pesos de los dos modelos ocupan menos de lo planificado |
| El registro daba ranuras, hilos y lote | También da la memoria planificada para el pico, avisa cuando las ranuras y los lotes fijados a mano necesitan más que el presupuesto, y nombra los asignadores | Los valores fijados a mano no se comprobaban |
| Un worker no decía nada cuando las ranuras no se repartían entre las réplicas | Avisa de que quedan ranuras ociosas o de que se rechazarán llamadas | Una ranura podía quedar ociosa para siempre |
| Nada avisaba cuando los modelos tienen más hilos que los procesadores que ve OpenMP | El motor avisa al arrancar, con lo que hay que cambiar | En un contenedor fijado el motor usaba 4.8 de sus 8 núcleos |
| `BLOCK_UNITS` de 400 | 200 | Las mismas palabras por segundo, cada bloque en la mitad de tiempo y con menos memoria |
| 2 ranuras × 4 hilos planificadas en 8 núcleos | Sin cambios | Es tan rápida como las demás dentro del ruido, con los bloques más cortos y la menor memoria |

## Configuración recomendada

Para producción, un nodo de 30 núcleos y 11.7 GB compartido con otras cargas, el motor con 8 núcleos y 3.5 GiB:

| Ajuste | Valor | Nota |
|---|---|---|
| Límite de procesador del motor | 8 núcleos, como cuota (no como cpuset) | El motor planifica a partir de él |
| Límite de memoria del motor | 3584 MiB | Pico medido con esta versión: 2.0 a 2.6 GiB |
| `ENGINE_SLOTS` | `2`, o sin fijar | El motor planifica 2 por sí mismo en 8 núcleos |
| `ENGINE_THREADS_PER_SLOT`, `ENGINE_BATCH_TOKENS` | Sin fijar | Planificados: 4 hilos y 2048 tokens |
| `ENGINE_MEMORY_SHARE` | `0.8` | Un presupuesto de 2.8 GiB; el pico planificado, 2.3 GiB, deja 1.2 GiB hasta el límite |
| `MALLOC_ARENA_MAX`, `MKL_DISABLE_FAST_MM`, `OMP_WAIT_POLICY` | Sin fijar | El motor fija las dos primeras; la tercera debe quedar sin fijar |
| `ENGINE_WORKER_REPLICAS` | Los workers, un divisor de las ranuras (1 o 2 con 2 ranuras) | |
| `WORKER_CONCURRENCY` | `0` | El doble de las ranuras del motor, leídas de él |
| `BLOCK_UNITS` | `200`, el nuevo valor por defecto | La misma velocidad que con 400, cada bloque en la mitad de tiempo |
