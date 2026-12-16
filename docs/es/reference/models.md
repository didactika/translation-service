---
title: Modelos
summary: Todos los modelos que conoce el motor, con sus repositorios y revisiones exactas, cómo se ejecutan, sus idiomas, su licencia, la memoria y el lote que planifica el motor para ellos y las cifras medidas por el estudio y dentro del motor.
order: 50
---

La biblioteca del motor (`engine/translation_engine/library.py`) contiene los modelos que puede ejecutar sin un archivo de rutas. `ENGINE_MODEL` elige una de sus entradas. Esta página describe cada entrada.

En esta página aparecen tres conjuntos de cifras, cada uno medido de forma distinta:

- **Planificado**: las cifras de la biblioteca, con las que el motor planifica sus ranuras. No son mediciones.
- **Estudio**: lo que midió el [estudio](page:studies/overview) en una estación de trabajo con un Intel Core i9-14900KF y sin tarjeta gráfica, con la traducción limitada a 8 núcleos, entre inglés, español, francés, italiano y portugués (20 direcciones). COMET, chrF++ y BLEU sobre las mismas 30 frases por dirección del conjunto de prueba FLoRes-200; la velocidad, sobre todas las frases que tradujo el motor, cuyo número se indica; la memoria máxima del proceso.
- **Comprobación en el motor**: los modelos de la biblioteca ejecutados dentro de este motor con sus pesos reales, en 4 núcleos. Todos los modelos se cargaron y tradujeron correctamente frases en español, inglés, francés, italiano, portugués y alemán; la memoria es la que estaba en uso después de la comprobación, y cada modelo se cargó desde su carpeta en 4 a 7 segundos.

## Resumen

| `ENGINE_MODEL` | Modelos | Idiomas | Licencia | COMET (estudio) | Palabras por segundo (estudio) |
|---|---|---|---|---|---|
| `opus-mt` | `to_romance`, `from_romance` | Los 20 pares de `en`, `es`, `fr`, `it`, `pt` | Apache-2.0 | 87.4 | 171 |
| `nllb-200-600m` | `nllb-200-600m` | Todos los pares de `ENGINE_LANGUAGES` | CC BY-NC 4.0: no apto para uso comercial | 86.4 | 69 |
| `nllb-200-1.3b` | `nllb-200-1.3b` | Todos los pares de `ENGINE_LANGUAGES` | CC BY-NC 4.0: no apto para uso comercial | 87.2 | 14 |
| `m2m100-418m` | `m2m100-418m` | Todos los pares de `ENGINE_LANGUAGES` | MIT | 84.7 | 68 |
| `m2m100-1.2b` | `m2m100-1.2b` | Todos los pares de `ENGINE_LANGUAGES` | MIT | 86.5 | 14 |
| `fake` | `fake` | Los 20 pares de `en`, `es`, `fr`, `it`, `pt` | | | |

## `opus-mt`

El valor predeterminado. Dos modelos OPUS-MT de la serie «tc-bible-big», publicados en Hugging Face por `Helsinki-NLP`, que entre ambos cubren los 20 pares de inglés, español, francés, italiano y portugués.

| | `to_romance` | `from_romance` |
|---|---|---|
| Traduce | Del alemán, el inglés, el francés, el portugués y el español a las lenguas romances | De las lenguas romances al alemán, el inglés, el francés, el portugués y el español |
| Repositorio | `Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc` | `Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa` |
| Revisión | `1159ef376d48fd8d4a11b88917e7a8a1022beb6f` | `4bcdcc2580bef62cae46ec574655c22219f3aaf3` |
| Tokenizador | Del mismo repositorio y la misma revisión | Del mismo repositorio y la misma revisión |
| Etiquetas del idioma de destino | `en` `eng`, `es` `spa`, `fr` `fra`, `it` `ita`, `pt` `por`, `de` `deu` | Las mismas |
| Rutas | `en` a `es`, `fr`, `it`, `pt`; `es` a `fr`, `it`, `pt`; `fr` a `it`, `pt`; `pt` a `es`, `fr`, `it` | Todos los idiomas a `en`; `fr` a `es`; `it` a `es`, `fr`, `pt` |

| Elemento | Valor |
|---|---|
| Adaptador | `opus-mt` |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8, convertidos al construir la imagen, con la atención de la capa 4 del decodificador promediada sobre sus cabezas |
| Alineación de los segmentos | Por atención |
| Memoria planificada | 384 MiB por modelo cargado, 768 MiB para los dos; 400 KiB por token de un lote en curso |
| Lote | 2048 tokens |
| Puntuaciones de las rutas incorporadas | Ninguna (`null`) |
| Licencia | Apache-2.0 |

| Estudio | Valor |
|---|---|
| COMET | 87.4; peor dirección, español a francés, 85.5 |
| chrF++ | 57.9 |
| BLEU | 32.9 |
| Palabras por segundo | 171, sobre 200 frases por dirección |
| Minutos para 7,200 palabras a 4 idiomas | 2.8 |
| Memoria máxima | 2.6 GB (2,652 MB) |
| Carga del modelo | 7.8 s |

Comprobación en el motor: 0.67 GiB en uso para los dos modelos.

## `nllb-200-600m`

NLLB-200 distilled 600M, un modelo de muchos a muchos de 200 idiomas. Los pesos llegan ya convertidos a CTranslate2 con pesos int8 desde un repositorio, y el tokenizador, desde el repositorio del modelo original.

| Elemento | Valor |
|---|---|
| Adaptador y esquema | `multilingual`, `nllb` |
| Pesos | `JustFrederik/nllb-200-distilled-600M-ct2-int8`, revisión `302d78f00e6fdb50a1064059df7c392b735e9d05` |
| Tokenizador | `facebook/nllb-200-distilled-600M`, revisión `f8d333a098d19b4fd9a8b18f94170487ad3f821d` |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8 |
| Idiomas | Todos los pares de `ENGINE_LANGUAGES`. El motor conoce el código NLLB de 38 idiomas; los demás necesitan `tags` en un archivo de rutas |
| Alineación de los segmentos | Por longitud |
| Memoria planificada | 896 MiB cargado; 1024 KiB por token de un lote en curso |
| Lote | 1024 tokens |
| Licencia | CC BY-NC 4.0: no apto para uso comercial |

| Estudio | Valor |
|---|---|
| COMET | 86.4; peor dirección, español a francés, 84.1 |
| chrF++ | 55.9 |
| BLEU | 31.2 |
| Palabras por segundo | 69, sobre 200 frases por dirección |
| Minutos para 7,200 palabras a 4 idiomas | 7.0 |
| Memoria máxima | 3.3 GB (3,375 MB) |
| Carga del modelo | 6.64 s |

Comprobación en el motor: 0.97 GiB en uso.

## `nllb-200-1.3b`

NLLB-200 distilled 1.3B, la versión más grande del mismo modelo.

| Elemento | Valor |
|---|---|
| Adaptador y esquema | `multilingual`, `nllb` |
| Pesos | `OpenNMT/nllb-200-distilled-1.3B-ct2-int8`, revisión `70f572adafa4794890ce7826156a4209717855af` |
| Tokenizador | `facebook/nllb-200-distilled-1.3B`, revisión `7be3e24664b38ce1cac29b8aeed6911aa0cf0576` |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8 |
| Idiomas | Todos los pares de `ENGINE_LANGUAGES`, como en NLLB-200 600M |
| Alineación de los segmentos | Por longitud |
| Memoria planificada | 1664 MiB cargado; 1536 KiB por token de un lote en curso |
| Lote | 512 tokens |
| Licencia | CC BY-NC 4.0: no apto para uso comercial |

| Estudio | Valor |
|---|---|
| COMET | 87.2; peor dirección, español a francés, 85.3 |
| chrF++ | 57.6 |
| BLEU | 32.2 |
| Palabras por segundo | 14, sobre 30 frases por dirección |
| Minutos para 7,200 palabras a 4 idiomas | 33.1 |
| Memoria máxima | 2.8 GB (2,850 MB) |
| Carga del modelo | 7.15 s |

Comprobación en el motor: 1.68 GiB en uso.

## `m2m100-418m`

M2M100 418M, un modelo de muchos a muchos de 100 idiomas.

| Elemento | Valor |
|---|---|
| Adaptador y esquema | `multilingual`, `m2m100` |
| Pesos | `jncraton/m2m100_418M-ct2-int8`, revisión `7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0` |
| Tokenizador | `facebook/m2m100_418M`, revisión `55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636` |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8 |
| Idiomas | Todos los pares de `ENGINE_LANGUAGES`, entre los 100 códigos de M2M100 enumerados en [Elegir un modelo](page:guides/choose-a-model) |
| Alineación de los segmentos | Por longitud |
| Memoria planificada | 640 MiB cargado; 800 KiB por token de un lote en curso |
| Lote | 1024 tokens |
| Licencia | MIT |

| Estudio | Valor |
|---|---|
| COMET | 84.7; peor dirección, español a francés, 82.2 |
| chrF++ | 54.1 |
| BLEU | 27.5 |
| Palabras por segundo | 68, sobre 200 frases por dirección |
| Minutos para 7,200 palabras a 4 idiomas | 7.0 |
| Memoria máxima | 2.7 GB (2,801 MB) |
| Carga del modelo | 7.27 s |

Comprobación en el motor: 0.65 GiB en uso.

## `m2m100-1.2b`

M2M100 1.2B, la versión más grande del mismo modelo.

| Elemento | Valor |
|---|---|
| Adaptador y esquema | `multilingual`, `m2m100` |
| Pesos | `jncraton/m2m100_1.2B-ct2-int8`, revisión `e50078df6be13a88592b70ea42f4d74c2082e448` |
| Tokenizador | `facebook/m2m100_1.2B`, revisión `7b36184180524c1a1bbfa37f120a608046250b98` |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8 |
| Idiomas | Todos los pares de `ENGINE_LANGUAGES`, entre los 100 códigos de M2M100 |
| Alineación de los segmentos | Por longitud |
| Memoria planificada | 1408 MiB cargado; 1536 KiB por token de un lote en curso |
| Lote | 512 tokens |
| Licencia | MIT |

| Estudio | Valor |
|---|---|
| COMET | 86.5; peor dirección, italiano a francés, 83.9 |
| chrF++ | 55.9 |
| BLEU | 30.2 |
| Palabras por segundo | 14, sobre 30 frases por dirección |
| Minutos para 7,200 palabras a 4 idiomas | 34.5 |
| Memoria máxima | 2.5 GB (2,551 MB) |
| Carga del modelo | 6.14 s |

Comprobación en el motor: 1.37 GiB en uso.

## `fake`

Un modelo sin pesos, para las pruebas y para probar el servicio sin modelos. Escribe cada palabra precedida del idioma de destino (`es:hola`), para que una prueba pueda ver qué palabras fueron a dónde, y devuelve una atención que empareja cada palabra consigo misma. Un texto que contiene `LOOP` sale como un bucle roto salvo que se prohíba la repetición, lo que permite a las pruebas ejercitar el tratamiento de las traducciones rotas.

| Elemento | Valor |
|---|---|
| Adaptador | `fake` |
| Rutas | Los 20 pares de `en`, `es`, `fr`, `it`, `pt`, cada uno con la puntuación 1.0 |
| Memoria planificada | Ninguna |

`ENGINE_MODEL=fake` lo ejecuta incluso cuando hay un archivo de rutas fijado. El repositorio midió con él la sobrecarga del plano de control; véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing).

## Ajustes comunes a todos los modelos

| Ajuste | Valor |
|---|---|
| Dispositivo | El procesador (`cpu`) |
| Pesos | int8 (`compute_type` `int8`) |
| *Beam* | 4 |
| Traducción más larga | 256 tokens |
| Trozo más largo que se entrega al modelo | 220 caracteres; los textos más largos se cortan y se vuelven a unir |
| Nueva traducción de un resultado roto | Una vez, prohibiendo que se repita cualquier secuencia de 3 tokens |
| Hilos | `inter_threads` igual a las ranuras del motor, `intra_threads` igual a sus hilos por ranura |
