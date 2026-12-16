---
title: Workers y lotes
summary: Cuántas traducciones ejecutar a la vez, con cuántos hilos y con qué tamaño de lote, medido con una hora de segmentos con tiempos a cuatro idiomas, qué implica para dimensionar el motor y cómo se comportó la traducción junto a otra carga en la prueba de carga.
order: 50
---

Una máquina con varios núcleos puede ejecutar una traducción con muchos hilos, o varias traducciones a la vez con menos hilos cada una. Además, cada traducción entrega sus frases al modelo en *lotes*, cuyo tamaño se cuenta en *tokens*, los trozos de palabras que lee un modelo. Esta página presenta el estudio que midió ambas cosas, y la prueba de carga en la que la traducción se ejecutó junto a otra carga.

## Qué se midió

| Condición | Valor |
|---|---|
| Contenido | Un conjunto de prueba en español de segmentos con tiempos que abarcan una hora: 791 segmentos, 9,163 palabras |
| Idiomas de destino | Portugués, francés, italiano e inglés |
| Máquina | La máquina de pruebas del estudio, un Intel Core i9-14900KF sin tarjeta gráfica |
| Contenedor | 8 núcleos, el límite del contenedor de traducción, y 4 GB de memoria |
| Ajustes | **Traducciones a la vez**: cuántas traducciones se ejecutaban al mismo tiempo. **Hilos de cada una**: los núcleos de procesador que usaba cada una. **Tokens por lote**: el tamaño de los lotes entregados al modelo |
| Medidas | Los segundos para traducir la hora a los cuatro idiomas, y el pico de memoria, muestreado cada 0.2 segundos |

## El resultado

| Traducciones a la vez | Hilos por traducción | Tokens por lote | Segundos | Memoria máxima |
|---|---|---|---|---|
| 1 | 8 | 2048 | 108.4 | 2.23 GB |
| 1 | 8 | 1024 | 143.5 | 1.52 GB |
| 1 | 8 | 512 | 216.9 | 1.06 GB |
| 2 | 4 | 2048 | 69.5 | 3.01 GB |
| 2 | 4 | 1024 | 64.4 | 2.27 GB |
| 3 | 2 | 1024 | 53.3 | 2.79 GB |
| 3 | 2 | 512 | 54 | 1.69 GB |
| 4 | 2 | 2048 | 44.6 | 6.15 GB |
| 4 | 2 | 1024 | 46.8 | 3.47 GB |
| 4 | 2 | 512 | 50.6 | 1.94 GB |
| 4 | 2 | 256 | 62.3 | 1.33 GB |

### Lo que muestran las cifras

- **Los lotes más pequeños son más lentos.** Con una traducción de 8 hilos, la hora tardó 108.4 segundos con lotes de 2048 tokens, 143.5 con 1024 y 216.9 con 512. El estudio no tiene ninguna ejecución con una traducción y otro número de hilos, así que no muestra si más hilos ayudan a una traducción.
- **Varias traducciones a la vez son más rápidas.** Cuatro a la vez con 2 hilos cada una tardaron desde 44.6 segundos, con lotes de 2048 tokens, hasta 62.3 segundos, con 256.
- **El lote determina la memoria.** Cuatro traducciones con lotes de 2048 tokens llegaron a 6.15 GB, más que los 4 GB del contenedor; el archivo de resultados no registra ningún fallo por falta de memoria en esa ejecución. Con lotes de 512 tokens, las mismas cuatro traducciones se quedaron en 1.94 GB.
- **El punto que propone el estudio.** Cuatro traducciones a la vez con 2 hilos cada una y lotes de 512 tokens: 50.6 segundos para la hora a cuatro idiomas y 1.94 GB, frente a 108.4 segundos y 2.23 GB para una traducción de 8 hilos con lotes de 2048 tokens.

El estudio no recomienda una configuración cuya memoria quede a menos de 1.5 GB del límite de su contenedor: en un contenedor de 4 GB, por encima de 2.5 GB. Cuatro filas de la tabla superan esa línea: 2 × 4 con 2048 tokens (3.01 GB), 3 × 2 con 1024 (2.79 GB), 4 × 2 con 2048 (6.15 GB) y 4 × 2 con 1024 (3.47 GB). Del resto, la más rápida es la de cuatro traducciones de 2 hilos con 512 tokens.

## Qué implica para el servicio

Los tres ajustes del estudio corresponden a tres ajustes del motor:

| Estudio | Motor | Planificado por defecto |
|---|---|---|
| Traducciones a la vez | `ENGINE_SLOTS`, las ranuras | Los núcleos divididos entre los hilos, con el límite de la memoria |
| Hilos de cada una | `ENGINE_THREADS_PER_SLOT` | 4, o los núcleos cuando hay menos |
| Tokens por lote | `ENGINE_BATCH_TOKENS` | 2048 para OPUS-MT |

En 8 núcleos y 4 GB, el motor planifica por sí solo 2 ranuras de 4 hilos con lotes de 2048 tokens: la fila de 69.5 segundos y 3.01 GB. Para ejecutar el punto del estudio, fije `ENGINE_SLOTS=4`, `ENGINE_THREADS_PER_SLOT=2` y `ENGINE_BATCH_TOKENS=512`, y ajuste `WORKER_CONCURRENCY` a las 4 ranuras. El estudio no midió el propio motor con estos ajustes. Véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing).

## Junto a otra carga: la prueba de carga

El estudio planificó para una máquina de 30 núcleos y 12 GB que traduce mientras otra carga, intensiva en procesador, se ejecuta en la misma máquina. En la prueba de carga, esa vecina se ejecutó en su propio contenedor de 20 núcleos y 8 GB con seis configuraciones, cada una con un número distinto de núcleos ocupados, mientras la traducción seguía traduciendo segmentos con tiempos con OPUS-MT en sus propios 8 núcleos.

| Vecina | Núcleos ocupados por la vecina | Memoria de la vecina (muestreada) | Traducción al mismo tiempo | Total con la reserva de 1.5 GB |
|---|---|---|---|---|
| A (la configuración que conservó el estudio) | 9.0 | 5.0 GB | 200 palabras/s, 2.0 GB | 8.5 GB de 12 GB |
| B | 10.5 | 6.5 GB | 186 palabras/s, 2.1 GB | 10.1 GB de 12 GB |
| C | 9.2 | 5.1 GB | 228 palabras/s, 2.2 GB | 8.8 GB de 12 GB |
| D | 4.9 | 4.9 GB | 230 palabras/s, 2.1 GB | 8.5 GB de 12 GB |
| E | 17.7 | 6.7 GB | 124 palabras/s, 2.1 GB | 10.3 GB de 12 GB |
| F | 5.3 | 4.9 GB | 253 palabras/s, 2.0 GB | 8.4 GB de 12 GB |

Las cifras de la vecina se dan aquí solo como contexto de la traducción.

- La traducción se mantuvo entre 124 y 253 palabras por segundo según la vecina que tenía al lado. Fue más lenta, 124 palabras por segundo, junto a la configuración que mantenía ocupados 17.7 núcleos, y más rápida, 253, junto a una que mantenía ocupados 5.3.
- Junto a la configuración que conservó el estudio, tradujo 200 palabras por segundo con 2.0 GB muestreados, y la máquina entera usó 8.5 GB de sus 12 GB, contando los 1.5 GB reservados para el resto de un despliegue.
- Con el pico de memoria de la traducción, 2.7 GB, en lugar de los 2.0 GB muestreados, el total es de 9.2 GB de 12 GB.
- Ninguna fila superó los 12 GB de la máquina con sus valores muestreados. Los picos reales son más altos que los muestreados, así que las filas de 10.1 GB y 10.3 GB son las más cercanas al límite.

### Tiempo de máquina para 7,200 palabras

Traducir 7,200 palabras a cuatro idiomas son unas 28,800 palabras. A las 201 palabras por segundo que midió el estudio junto a la vecina que conservó, se tarda 28,800 ÷ 201 ÷ 60 = 2.4 minutos; sola, a 171 palabras por segundo, 2.8 minutos.
