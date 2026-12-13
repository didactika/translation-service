---
title: Workers y lotes
summary: Cuántas traducciones ejecutar a la vez, con cuántos hilos y con qué tamaño de lote, medido con una hora de subtítulos a cuatro idiomas, qué implica para dimensionar el motor y cómo se comportó la traducción junto a la transcripción en la prueba de carga.
order: 50
---

Una máquina con varios núcleos puede ejecutar una traducción con muchos hilos, o varias traducciones a la vez con menos hilos cada una. Además, cada traducción entrega sus frases al modelo en *lotes*, cuyo tamaño se cuenta en *tokens*, los trozos de palabras que lee un modelo. Esta página presenta el estudio que midió ambas cosas, y la prueba de carga en la que la traducción se ejecutó junto a la transcripción.

## Qué se midió

| Condición | Valor |
|---|---|
| Contenido | Una hora de subtítulos en español: 791 segmentos, 9,163 palabras |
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

## Junto a la transcripción: la prueba de carga

El estudio planificó para una máquina de 30 núcleos y 12 GB que transcribe y traduce al mismo tiempo. En la prueba de carga, diez grabaciones reales completas de clases, unas 4.3 horas, se pusieron en cola para transcribirlas en 20 núcleos, mientras la traducción seguía traduciendo subtítulos en sus propios 8 núcleos. Cada fila es una configuración de la transcripción; en la recomendada, la traducción se ejecutó con OPUS-MT.

| Configuración de la transcripción | Horas de vídeo transcritas por hora | Cola de 10 grabaciones | Memoria de la transcripción (muestreada), núcleos ocupados | Traducción al mismo tiempo | Total con la reserva de 1.5 GB |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, lotes de 4 ordenados, 3 grabaciones × 6 hilos (recomendada) | 38.8× | 6.6 min | 5.0 GB, 9.0 núcleos | 200 palabras/s, 2.0 GB | 8.5 GB de 12 GB |
| Cohere Transcribe 2.0 nano, lotes de 8 ordenados, 3 × 6 | 46.1× | 5.5 min | 6.5 GB, 10.5 núcleos | 186 palabras/s, 2.1 GB | 10.1 GB de 12 GB |
| Cohere Transcribe 2.0 nano, lotes de 4 sin ordenar, 3 × 6 | 30.9× | 8.3 min | 5.1 GB, 9.2 núcleos | 228 palabras/s, 2.2 GB | 8.8 GB de 12 GB |
| Entorno de ejecución en Rust, ventanas de 5 minutos, 1 × 8 | 25.8× | 9.9 min | 4.9 GB, 4.9 núcleos | 230 palabras/s, 2.1 GB | 8.5 GB de 12 GB |
| llama.cpp GGUF Q8, 5 × 4 | 24.8× | 10.3 min | 6.7 GB, 17.7 núcleos | 124 palabras/s, 2.1 GB | 10.3 GB de 12 GB |
| Entorno de ejecución en Rust, ventanas de 5 minutos, 1 × 20 | 20.4× | 12.5 min | 4.9 GB, 5.3 núcleos | 253 palabras/s, 2.0 GB | 8.4 GB de 12 GB |

*Horas de vídeo transcritas por hora*, escrito `×`, son las horas de audio transcritas por hora de reloj. Las cifras de transcripción pertenecen al estudio de voz y se dan aquí solo como contexto de la traducción.

- La traducción se mantuvo entre 124 y 253 palabras por segundo según la transcripción que tenía al lado. Fue más lenta, 124 palabras por segundo, junto a la configuración que mantenía ocupados 17.7 núcleos, y más rápida, 253, junto a una que mantenía ocupados 5.3.
- Junto a la transcripción recomendada, tradujo 200 palabras por segundo con 2.0 GB muestreados, y la máquina entera usó 8.5 GB de sus 12 GB, contando los 1.5 GB reservados para el resto de un despliegue.
- Con el pico de memoria que la decisión cuenta para la traducción, 2.7 GB, en lugar de los 2.0 GB muestreados, el total es de 9.2 GB de 12 GB.
- Ninguna fila superó los 12 GB de la máquina con sus valores muestreados. Los picos reales son más altos que los muestreados, así que las filas de 10.1 GB y 10.3 GB son las más cercanas al límite.

### Tiempo de máquina por hora de vídeo

La transcripción y la traducción usan núcleos distintos y se ejecutan juntas, así que una cola avanza al ritmo de la más lenta de las dos.

| Paso | Tiempo por hora de vídeo |
|---|---|
| Transcripción, configuración recomendada, 38.8× | 60 ÷ 38.8 = 1.55 minutos |
| Traducción a cuatro idiomas: unas 28,800 palabras; a las 201 palabras por segundo del estudio, traduce 25 horas de vídeo por hora | 60 ÷ 25 = 2.4 minutos |

La cola de diez grabaciones, unas 4.3 horas, tardó 6.6 minutos con la transcripción recomendada.
