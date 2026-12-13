---
title: Motores de traducción
summary: Todos los motores de traducción que midió el estudio, con su calidad, velocidad, memoria y licencia, su calidad en cada una de las 20 direcciones, los motores que fallaron o se descartaron y cómo se comparan los modelos de lenguaje con los modelos de traducción.
order: 20
---

![Calidad, velocidad y memoria máxima de cada motor de traducción en su mejor configuración medida](asset:study-translation-engines-es.svg)

*Cada motor en su mejor configuración medida, en la máquina de pruebas con 8 núcleos y sin tarjeta gráfica. COMET sobre las mismas 30 frases por dirección en las 20 direcciones entre inglés, español, francés, italiano y portugués; velocidad sobre todas las frases que tradujo cada motor. El eje de calidad empieza en 84. La primera fila es el valor predeterminado del servicio; la última, la configuración en uso antes del estudio.*

Esta página da todas las cifras que midió el estudio sobre los motores de traducción. Un *motor* es un modelo ejecutado de una forma determinada: el mismo modelo con otro entorno de ejecución u otros ajustes cuenta como otro motor.

## Cómo se midieron los motores

| Condición | Valor |
|---|---|
| Máquina | Una estación de trabajo con un procesador Intel Core i9-14900KF, 64 GB de memoria y sin usar tarjeta gráfica |
| Contenedor | El contenedor de traducción del estudio: 8 núcleos, 4 GB de memoria, sin intercambio. Dos picos de la tabla superan los 4 GB, y sus resultados no registran ningún fallo por falta de memoria |
| Hilos | 8 para todos los motores |
| Direcciones | Los 20 pares ordenados de inglés, español, francés, italiano y portugués |
| Calidad | chrF++, COMET y BLEU frente a las traducciones humanas de las frases de prueba de FLoRes-200, sobre las mismas 30 frases por dirección para todos los motores: 600 frases por motor |
| Velocidad | Palabras por segundo sobre todas las frases que tradujo el motor: 200 por dirección en unos motores, 30 en otros |
| Memoria | La memoria residente más alta del proceso, muestreada cada 0.2 segundos |

*chrF++* mide cuántos caracteres y palabras de una traducción coinciden con la traducción humana; *COMET* es una puntuación que asigna un modelo entrenado con valoraciones humanas; *BLEU* mide cuántas secuencias de palabras coinciden. Las tres van de 0 a 100, y más alto es mejor. El estudio considera no concluyentes las diferencias de menos de un punto. [Visión general del estudio](page:studies/overview) explica todas las cifras.

## Los motores

Se compararon dos familias:

- **Modelos de traducción**, construidos para traducir: OPUS-MT, NLLB-200, M2M100 y los modelos de Argos Translate. Se ejecutaron con CTranslate2, una biblioteca que ejecuta modelos de traducción con rapidez en procesadores, o con el propio Argos.
- **Modelos de lenguaje**, modelos que escriben texto palabra tras palabra y que aquí se usaron para traducir: SalamandraTA 2B, TranslateGemma 4B, Hy-MT3 1.8B y EuroLLM 1.7B. Se ejecutaron *cuantizados* a Q4, con sus pesos reducidos a unos 4 bits cada uno para ocupar menos memoria.

Ordenados por chrF++:

| Motor | Tipo y entorno de ejecución | chrF++ | COMET | BLEU | Palabras por segundo | Minutos para 1 h de vídeo a 4 idiomas | Memoria máxima | Licencia |
|---|---|---|---|---|---|---|---|---|
| SalamandraTA 2B, Q4 | Modelo de lenguaje (cuantizado) | 58.4 | 87.7 | 33.5 | 18 | 25.9 | 2.1 GB | Apache 2.0 |
| OPUS-MT tc-bible-big (dos modelos) | CTranslate2, int8 | 57.9 | 87.4 | 32.9 | 171 | 2.8 | 2.6 GB | Apache 2.0 |
| NLLB-200 1.3B | CTranslate2 | 57.6 | 87.2 | 32.2 | 14 | 33.1 | 2.8 GB | CC BY-NC 4.0 (no comercial) |
| Hy-MT3 1.8B, Q4 | Modelo de lenguaje (cuantizado) | 57.0 | 87.0 | 30.2 | 14 | 33.6 | 2.0 GB | Apache 2.0 |
| EuroLLM 1.7B, Q4 | Modelo de lenguaje (cuantizado) | 56.1 | 86.6 | 29.3 | 22 | 21.9 | 1.9 GB | Apache 2.0 |
| TranslateGemma 4B, Q4 | Modelo de lenguaje (cuantizado) | 56.0 | 87.6 | 28.4 | 9 | 53.9 | 4.3 GB | Gemma |
| M2M100 1.2B | CTranslate2 | 55.9 | 86.5 | 30.2 | 14 | 34.5 | 2.5 GB | MIT |
| NLLB-200 600M | CTranslate2 | 55.9 | 86.4 | 31.2 | 69 | 7.0 | 3.3 GB | CC BY-NC 4.0 (no comercial) |
| Argos Translate, frase a frase (configuración en uso antes del estudio) | Argos (OpenNMT) | 55.2 | 84.8 | 28.2 | 8 | 60.0 | 1.6 GB | MIT / CC0 |
| Argos Translate, por lotes, todos los modelos cargados | Argos | 55.0 | 84.8 | 29.9 | 310 | 1.5 | 4.9 GB | MIT / CC0 |
| Argos Translate, por lotes | Argos | 55.0 | 84.8 | 29.9 | 308 | 1.6 | 2.2 GB | MIT / CC0 |
| M2M100 418M | CTranslate2 | 54.1 | 84.7 | 27.5 | 68 | 7.0 | 2.7 GB | MIT |

*Minutos para 1 hora de vídeo a 4 idiomas* son 28,800 palabras, cuatro veces las 7,200 palabras que el estudio supone que contiene una grabación media en una hora, divididas entre las palabras por segundo.

Lo que muestra la tabla:

- **OPUS-MT** tiene un COMET de 87.4, 0.3 puntos por debajo del mejor, SalamandraTA 2B, y el segundo chrF++, 57.9. Traduce 171 palabras por segundo, unas nueve veces más rápido que SalamandraTA 2B, y necesita 2.8 minutos para una hora de vídeo a cuatro idiomas.
- **Los modelos de lenguaje** traducen tan bien como los mejores modelos de traducción, a menos de un punto de COMET, pero despacio: de 9 a 22 palabras por segundo.
- **NLLB-200 1.3B** es el mejor de los modelos de muchos a muchos, con un COMET de 87.2, a 14 palabras por segundo. **NLLB-200 600M** es cinco veces más rápido, 69 palabras por segundo, con 0.8 puntos menos de COMET. Ambos tienen licencia CC BY-NC 4.0, que no permite el uso comercial.
- **M2M100 1.2B** alcanza 86.5 a 14 palabras por segundo; **M2M100 418M** tiene el COMET más bajo de la tabla, 84.7, a 68 palabras por segundo.
- **Argos Translate**, una frase cada vez, la configuración en uso antes del estudio, traduce 8 palabras por segundo: una hora de vídeo a cuatro idiomas tarda una hora. Entregados por lotes, los mismos modelos traducen 308 palabras por segundo con el mismo COMET, 84.8, y 2.2 GB de memoria; con todos los modelos cargados a la vez, 310 palabras por segundo y 4.9 GB. Pasar Argos a lotes era el cambio más barato, pero sigue 2.6 puntos de COMET por debajo de OPUS-MT.

## La peor dirección de cada motor

La media oculta las direcciones en las que un motor es débil. Esta tabla da, para cada motor, la dirección con su COMET más bajo.

| Motor | COMET | chrF++ | Peor dirección según COMET | COMET en esa dirección |
|---|---|---|---|---|
| SalamandraTA 2B, Q4 | 87.7 | 58.4 | it → fr | 85.8 |
| TranslateGemma 4B, Q4 | 87.6 | 56.0 | es → fr | 85.2 |
| OPUS-MT tc-bible-big (dos modelos) | 87.4 | 57.9 | es → fr | 85.5 |
| NLLB-200 1.3B | 87.2 | 57.6 | es → fr | 85.3 |
| Hy-MT3 1.8B, Q4 | 87.0 | 57.0 | pt → fr | 83.1 |
| EuroLLM 1.7B, Q4 | 86.6 | 56.1 | es → fr | 83.4 |
| M2M100 1.2B | 86.5 | 55.9 | it → fr | 83.9 |
| NLLB-200 600M | 86.4 | 55.9 | es → fr | 84.1 |
| Argos Translate, por lotes, todos los modelos cargados | 84.8 | 55.0 | it → fr | 80.9 |
| Argos Translate, por lotes | 84.8 | 55.0 | it → fr | 80.9 |
| Argos Translate, frase a frase (configuración en uso antes del estudio) | 84.8 | 55.2 | es → fr | 81.0 |
| M2M100 418M | 84.7 | 54.1 | es → fr | 82.2 |

La peor dirección de todos los motores es hacia el francés: del español al francés en la mayoría, del italiano o del portugués al francés en los demás. OPUS-MT mantiene ahí 85.5.

## Calidad en cada dirección

chrF++ de cada motor en cada dirección, tal como figura en el archivo de resultados del motor. Estas cifras cubren todas las frases del archivo: 200 por dirección para OPUS-MT, NLLB-200 600M, M2M100 418M y Argos por lotes, 30 para los demás motores. Por tanto, no son exactamente las cifras de la comparación anterior, que usa las mismas 30 frases para todos los motores.

| Dirección | OPUS-MT | SalamandraTA 2B | TranslateGemma 4B | NLLB-200 1.3B | Hy-MT3 1.8B | EuroLLM 1.7B | M2M100 1.2B | NLLB-200 600M | M2M100 418M | Argos, por lotes |
|---|---|---|---|---|---|---|---|---|---|---|
| es → pt | 54.61 | 55.43 | 53.7 | 54.34 | 53.17 | 51.54 | 53.05 | 53.62 | 51.96 | 52.02 |
| es → fr | 54.53 | 56.15 | 53.64 | 54.5 | 52.95 | 51.89 | 52.07 | 52.03 | 50.26 | 52.44 |
| es → it | 50.63 | 51.58 | 48.37 | 50.61 | 48.87 | 44.97 | 49.15 | 47.75 | 46.7 | 48.06 |
| es → en | 57.39 | 60.12 | 58.19 | 59.51 | 58.64 | 58.25 | 56.18 | 57.49 | 52.83 | 55.43 |
| pt → es | 52.85 | 53.11 | 53.8 | 50.97 | 51.69 | 51.22 | 52.17 | 52.18 | 51.1 | 50.71 |
| pt → fr | 61.48 | 60.08 | 57.17 | 58.55 | 58.88 | 59.06 | 59.42 | 59.27 | 58.28 | 58.96 |
| pt → it | 54.29 | 51.48 | 51.94 | 52.27 | 51.96 | 51.03 | 52.81 | 52.36 | 50.81 | 50.79 |
| pt → en | 71.67 | 70.23 | 64.07 | 72.74 | 69.06 | 68.63 | 68.22 | 69.52 | 65.72 | 69.26 |
| fr → es | 51.67 | 50.1 | 50.16 | 51.41 | 48.41 | 50.23 | 49.68 | 50.29 | 48.99 | 49.38 |
| fr → pt | 61.59 | 58.8 | 58.82 | 58.29 | 56.74 | 58.16 | 58.64 | 58.75 | 57.87 | 59.68 |
| fr → it | 53.49 | 52.03 | 49.72 | 50.86 | 50.67 | 47.98 | 49.6 | 50.82 | 50.66 | 50.84 |
| fr → en | 67.7 | 66.27 | 65.64 | 65.64 | 65.73 | 65.41 | 63.03 | 65.13 | 62.08 | 66.11 |
| it → es | 51.21 | 53.99 | 52.36 | 51.22 | 51.73 | 51.38 | 50.41 | 49.16 | 47.95 | 46.93 |
| it → pt | 56.9 | 56.57 | 54.72 | 55.24 | 55.91 | 55.59 | 55.91 | 54.3 | 53.6 | 53.91 |
| it → fr | 57.92 | 56.26 | 54.73 | 55.07 | 55.21 | 53.01 | 53.56 | 55.72 | 54 | 54.65 |
| it → en | 60.5 | 59.6 | 58.99 | 60.33 | 60.31 | 59.8 | 57.22 | 59.94 | 55.35 | 56.24 |
| en → es | 54.76 | 58.03 | 55.46 | 54.63 | 55.96 | 55.39 | 52.65 | 53.12 | 50.38 | 51.22 |
| en → pt | 71.87 | 73.01 | 64.93 | 69.93 | 73.51 | 69.27 | 67.8 | 69.02 | 65.12 | 68.9 |
| en → fr | 69.4 | 68.74 | 62.56 | 68.78 | 66 | 63.39 | 64.93 | 66.04 | 61.21 | 66.81 |
| en → it | 56.72 | 55.89 | 51.98 | 56.34 | 55.45 | 54.99 | 51.88 | 53.71 | 51.6 | 53.47 |

OPUS-MT tiene el chrF++ más alto de la fila en 11 de las 20 direcciones, y SalamandraTA 2B en 6. Del inglés al portugués está entre las dos mejores direcciones de todos los motores, y del español al italiano, entre las tres peores.

## Los archivos de resultados

Cada motor dejó un archivo de resultados. Esta tabla da lo que guarda cada archivo: cuántas frases por dirección tradujo, con cuántos hilos, su calidad sobre todas esas frases, su velocidad, el tiempo de carga del modelo, el pico de memoria y si terminó.

| Motor | Frases por dirección | Hilos | chrF++ del fichero | BLEU del fichero | COMET del fichero | Palabras por segundo | Carga del modelo (s) | Memoria máxima (MB) | Resultado |
|---|---|---|---|---|---|---|---|---|---|
| OPUS-MT tc-bible-big (dos modelos) | 200 | 8 | 58.56 | 32.91 | 87.37 | 171.3 | 7.8 | 2652 | completada |
| Argos Translate, frase a frase (configuración en uso antes del estudio) | 30 | 8 | 55.18 | 28.21 | 84.79 | 8 | 2.55 | 1669 | completada |
| Argos Translate, por lotes | 200 | 8 | 55.79 | 29.93 | 84.82 | 308.5 | 2.45 | 2206 | completada |
| Argos Translate, por lotes, todos los modelos cargados | 200 | 8 | 55.79 | 29.93 | 84.82 | 310.3 | 2.56 | 5029 | completada |
| NLLB-200 600M | 200 | 8 | 56.51 | 31.19 | 86.37 | 68.6 | 6.64 | 3375 | completada |
| NLLB-200 1.3B | 30 | 8 | 57.56 | 32.16 | 87.22 | 14.5 | 7.15 | 2850 | completada |
| M2M100 418M | 200 | 8 | 54.32 | 27.53 | 84.66 | 68.5 | 7.27 | 2801 | completada |
| M2M100 1.2B | 30 | 8 | 55.92 | 30.2 | 86.45 | 13.9 | 6.14 | 2551 | completada |
| SalamandraTA 2B, Q4 | 30 | 8 | 58.37 | 33.48 | 87.72 | 18.5 | 5.11 | 2141 | completada |
| TranslateGemma 4B, Q4 | 30 | 8 | 56.05 | 28.38 | 87.56 | 8.9 | 2.82 | 4433 | completada |
| EuroLLM 1.7B, Q4 | 30 | 8 | 56.06 | 29.27 | 86.56 | 21.9 | 3.93 | 1921 | completada |
| Hy-MT3 1.8B, Q4 | 30 | 8 | 57.04 | 30.21 | 86.98 | 14.3 | 4.82 | 2057 | completada |
| MADLAD-400 3B | — | — | — | — | — | — | — | — | no completada: sin memoria |

El chrF++ de un archivo cubre todas las frases del archivo. En los motores con 200 frases por dirección difiere del chrF++ sobre las 30 frases comunes de la tabla comparativa; en los motores con 30 frases por dirección, los dos coinciden.

## Motores que fallaron o se descartaron

| Motor | Qué ocurrió |
|---|---|
| MADLAD-400 3B | No terminó: se quedó sin memoria |
| MiniTranslator 2B | Descartado: no traduce portugués ni italiano |
| versorMT-EU10 | Descartado: necesita una biblioteca propia |
| VoxNexus-MT | Descartado: su acceso está restringido |

## Modelos de lenguaje frente a modelos de traducción

| | Mejor modelo de lenguaje, SalamandraTA 2B | OPUS-MT |
|---|---|---|
| COMET | 87.7 | 87.4 |
| chrF++ | 58.4 | 57.9 |
| BLEU | 33.5 | 32.9 |
| Palabras por segundo | 18 | 171 |
| Minutos para 1 hora de vídeo a 4 idiomas | 25.9 | 2.8 |
| Memoria máxima | 2.1 GB | 2.6 GB |
| Licencia | Apache 2.0 | Apache 2.0 |

La diferencia de calidad, 0.3 puntos de COMET y 0.5 de chrF++, es inferior a un punto y, por tanto, no concluyente. La diferencia de velocidad es de unas nueve veces. TranslateGemma 4B, el segundo modelo de lenguaje por COMET (87.6), traduce 9 palabras por segundo, unas diecinueve veces más despacio que OPUS-MT, y necesita 4.3 GB.

Ninguno de los modelos de lenguaje medidos traduce mejor que OPUS-MT en estos cinco idiomas por un margen concluyente, y todos son mucho más lentos. OPUS-MT es el modelo predeterminado; véase [Configuración recomendada](page:studies/recommended-configuration).

## Licencias

| Licencia | Motores |
|---|---|
| Apache 2.0 | OPUS-MT, SalamandraTA 2B, Hy-MT3 1.8B, EuroLLM 1.7B |
| MIT | M2M100 418M y 1.2B |
| MIT / CC0 | Argos Translate |
| CC BY-NC 4.0, no apto para uso comercial | NLLB-200 600M y 1.3B |
| Gemma | TranslateGemma 4B |
