---
title: Decisión
summary: La configuración que eligió el estudio para la traducción y por qué, lo que cuesta en memoria y en tiempo de máquina, las alternativas que dejó abiertas y qué valor de ENGINE_MODEL corresponde a cada motor del estudio.
order: 60
---

Esta página cierra la sección. Expone la configuración que se deriva del estudio, lo que cuesta, lo que quedó como alternativa y cómo aparece en el servicio cada motor del estudio.

Todas las cifras del estudio se midieron como describe la [Visión general del estudio](page:studies/overview): una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, con la traducción en un contenedor de 8 núcleos y 4 GB sin intercambio, en las 20 direcciones entre inglés, español, francés, italiano y portugués. La calidad es COMET y chrF++, de 0 a 100, sobre las mismas 30 frases por dirección del conjunto de prueba FLoRes-200; la velocidad son las palabras por segundo sobre todas las frases que tradujo un motor; la memoria es el pico del proceso, muestreado cada 0.2 segundos.

## La configuración elegida

| Aspecto | Elección del estudio | Página |
|---|---|---|
| Modelo | OPUS-MT tc-bible-big, dos modelos: uno hacia las lenguas romances y otro desde ellas. Licencia Apache 2.0 | [Motores de traducción](page:studies/translation-engines) |
| Entorno de ejecución | CTranslate2 en el procesador, pesos int8, frases entregadas por lotes | [Motores de traducción](page:studies/translation-engines) |
| Núcleos | 8 | [Workers y lotes](page:studies/workers-and-batches) |
| Contenedor | 4 GB, sin intercambio; pico medido de 2.7 GB | [Workers y lotes](page:studies/workers-and-batches) |
| Rutas | Directas; una ruta en dos pasos lideró en 4 de 20 direcciones por menos de un punto de chrF++, lo que el estudio califica de no concluyente | [Rutas](page:studies/routes) |
| Segmentos de subtítulos | Repartidos por la atención del modelo, que redujo las palabras colocadas fuera de su segmento del 3.88 % al 1.43 % en grabaciones reales | [Alineación de segmentos](page:studies/segment-alignment) |
| Traducciones a la vez | Varias, con pocos hilos cada una: 4 × 2 hilos con lotes de 512 tokens tradujeron una hora de subtítulos a cuatro idiomas en 50.6 segundos con 1.94 GB | [Workers y lotes](page:studies/workers-and-batches) |

## Lo que aporta

| Medida | Configuración en uso antes del estudio: Argos Translate, una frase cada vez | Elegida: OPUS-MT |
|---|---|---|
| COMET | 84.8 | 87.4 |
| chrF++ | 55.2 | 57.9 |
| BLEU | 28.2 | 32.9 |
| Palabras por segundo | 8 | 171 |
| Minutos para 1 hora de vídeo a 4 idiomas | 60.0 | 2.8 |
| Memoria máxima | 1.6 GB | 2.6 GB |
| Palabras por segundo junto a la transcripción recomendada, en la prueba de carga | No medido | 200 |

OPUS-MT gana 2.6 puntos de COMET respecto a la configuración en uso antes del estudio y traduce unas veinte veces más rápido. Una hora de vídeo pasa a cuatro idiomas en 2.8 minutos en lugar de en una hora.

## Por qué

- **Calidad.** Su COMET, 87.4, está 0.3 puntos por debajo del mejor motor medido, SalamandraTA 2B (87.7), y 0.2 por encima del mejor modelo de muchos a muchos, NLLB-200 1.3B (87.2). Las diferencias de menos de un punto no son concluyentes: OPUS-MT traduce tan bien como los mejores.
- **Velocidad.** Traduce 171 palabras por segundo, unas nueve veces más rápido que SalamandraTA 2B y doce veces más rápido que NLLB-200 1.3B.
- **Memoria.** Su pico, 2.6 GB, cabe en el contenedor de 4 GB y, junto a la transcripción, la máquina entera se mantiene dentro de sus 12 GB.
- **Subtítulos.** Devuelve su atención, lo que permite al servicio mantener cada palabra traducida en su propio segmento.
- **Licencia.** Apache 2.0. NLLB-200, el mejor modelo de muchos a muchos, tiene licencia CC BY-NC 4.0, que no permite el uso comercial.

## Lo que cuesta

### Memoria

| Parte | Memoria |
|---|---|
| Traducción, pico que cuenta la decisión | 2.7 GB |
| Traducción, muestreada en la prueba de carga junto a la transcripción recomendada | 2.0 GB |
| Transcripción, muestreada en la prueba de carga | 5.0 GB |
| Reservada para el resto de un despliegue | 1.5 GB |
| Total con el pico de la traducción | 9.2 GB de 12 GB |
| Total en la prueba de carga, muestreado | 8.5 GB de 12 GB |

Los dos totales solo difieren en la cifra que se usa para la traducción: su pico, 2.7 GB, o su memoria muestreada en la prueba de carga, 2.0 GB.

### Tiempo de máquina

| Paso | Tiempo por hora de vídeo |
|---|---|
| Traducción a cuatro idiomas sola, a 171 palabras por segundo | 2.8 minutos |
| Traducción a cuatro idiomas junto a la transcripción, a las 201 palabras por segundo del estudio | 2.4 minutos |
| Traducción con la configuración en uso antes del estudio, a 8 palabras por segundo | 60 minutos |

## Alternativas que dejó abiertas el estudio

No se eligió ninguna de ellas. Cada una responde a una restricción distinta.

| Alternativa | Qué aporta | Por qué no se eligió |
|---|---|---|
| SalamandraTA 2B, un modelo de lenguaje cuantizado a Q4 | COMET 87.7, el más alto | 18 palabras por segundo, unas nueve veces más lento que OPUS-MT, por una diferencia que no es concluyente |
| TranslateGemma 4B, un modelo de lenguaje cuantizado a Q4 | COMET 87.6 | 9 palabras por segundo, unas diecinueve veces más lento, y 4.3 GB |
| Argos Translate por lotes | La misma calidad que antes (COMET 84.8) a 308 palabras por segundo en lugar de 8, con 2.2 GB | El cambio más barato, pero 2.6 puntos de COMET por debajo de OPUS-MT |

## Del estudio a ENGINE_MODEL

El motor del servicio incluye cinco modelos incorporados. `ENGINE_MODEL` indica el que ejecuta. Esta tabla recorre todos los motores del estudio e indica si están en el motor y con qué nombre.

| Motor del estudio | Tipo y entorno de ejecución en el estudio | `ENGINE_MODEL` | Notas |
|---|---|---|---|
| OPUS-MT tc-bible-big, dos modelos | Modelos de traducción, CTranslate2 int8 | `opus-mt` | El valor predeterminado. COMET 87.4, 171 palabras por segundo |
| NLLB-200 1.3B | Modelo de traducción, CTranslate2 | `nllb-200-1.3b` | Para idiomas distintos de los cinco. COMET 87.2, 14 palabras por segundo. CC BY-NC 4.0: no apto para uso comercial |
| NLLB-200 600M | Modelo de traducción, CTranslate2 | `nllb-200-600m` | Para idiomas distintos de los cinco. COMET 86.4, 69 palabras por segundo. CC BY-NC 4.0: no apto para uso comercial |
| M2M100 1.2B | Modelo de traducción, CTranslate2 | `m2m100-1.2b` | Para idiomas distintos de los cinco. COMET 86.5, 14 palabras por segundo. MIT |
| M2M100 418M | Modelo de traducción, CTranslate2 | `m2m100-418m` | Para idiomas distintos de los cinco. COMET 84.7, 68 palabras por segundo. MIT |
| SalamandraTA 2B | Modelo de lenguaje, cuantizado a Q4 | No incluido | Tan bueno como OPUS-MT y unas nueve veces más lento |
| TranslateGemma 4B | Modelo de lenguaje, cuantizado a Q4 | No incluido | Tan bueno como OPUS-MT, unas diecinueve veces más lento y con 4.3 GB |
| Hy-MT3 1.8B | Modelo de lenguaje, cuantizado a Q4 | No incluido | COMET 87.0 a 14 palabras por segundo: por debajo de OPUS-MT en calidad y en velocidad |
| EuroLLM 1.7B | Modelo de lenguaje, cuantizado a Q4 | No incluido | COMET 86.6 a 22 palabras por segundo: por debajo de OPUS-MT en calidad y en velocidad |
| Argos Translate, una frase cada vez | Argos (OpenNMT) | No incluido | La configuración en uso antes del estudio: COMET 84.8 a 8 palabras por segundo |
| Argos Translate, por lotes | Argos | No incluido | COMET 84.8 a 308 palabras por segundo: 2.6 puntos por debajo de OPUS-MT |
| Argos Translate, por lotes, con todos los modelos cargados | Argos | No incluido | La misma calidad, 310 palabras por segundo, 4.9 GB |
| MADLAD-400 3B | No terminó | No incluido | Se quedó sin memoria |
| MiniTranslator 2B | Descartado | No incluido | No traduce portugués ni italiano |
| versorMT-EU10 | Descartado | No incluido | Necesita una biblioteca propia |
| VoxNexus-MT | Descartado | No incluido | Su acceso está restringido |

Los cuatro modelos de muchos a muchos están en el motor para los idiomas que OPUS-MT no traduce. El estudio los midió solo entre los cinco idiomas; no aporta nada sobre su calidad en otros. Véase [Elegir un modelo](page:guides/choose-a-model).

Un modelo que no está incorporado puede ejecutarse igualmente si lo admite uno de los adaptadores del motor: modelos OPUS-MT, y modelos NLLB-200 y M2M100 ya convertidos a CTranslate2. Véase [Añadir modelos y rutas propios](page:guides/add-your-own-models-and-routes).

## Comprobado dentro del motor

Los modelos del motor también se ejecutaron dentro de él, con sus pesos reales, en 4 núcleos. Todos los modelos incorporados se cargaron desde su carpeta en 4 a 7 segundos y tradujeron correctamente frases en español, inglés, francés, italiano, portugués y alemán.

| `ENGINE_MODEL` | Memoria en uso después de la comprobación |
|---|---|
| `opus-mt` (dos modelos) | 0.67 GiB |
| `nllb-200-600m` | 0.97 GiB |
| `nllb-200-1.3b` | 1.68 GiB |
| `m2m100-418m` | 0.65 GiB |
| `m2m100-1.2b` | 1.37 GiB |

La misma comprobación tradujo tres segmentos de subtítulos con OPUS-MT, que reparte una frase entre sus segmentos por atención, y con NLLB-200 600M, que la reparte por longitud; [Segmentos y alineación](page:concepts/segments-and-alignment) muestra la diferencia.

## En qué se aparta el servicio del estudio

El servicio sigue la decisión, con estas diferencias. El estudio no midió ninguna de ellas.

| Tema | Estudio | Servicio |
|---|---|---|
| Traducciones a la vez, hilos y lote | 4 traducciones de 2 hilos con lotes de 512 tokens en 8 núcleos, entre las conclusiones en las que se basa la decisión | Por defecto, el motor planifica a partir de los núcleos y la memoria de su contenedor: como máximo 4 hilos por ranura, y el lote de cada modelo, 2048 tokens para OPUS-MT. En 8 núcleos, eso da 2 ranuras de 4 hilos. Fije `ENGINE_SLOTS=4`, `ENGINE_THREADS_PER_SLOT=2` y `ENGINE_BATCH_TOKENS=512` para usar el punto del estudio |
| Rutas | Medidas de forma directa y en dos pasos | Solo directas, un modelo fijo por dirección para `opus-mt`; coincide con la mejor ruta directa del estudio en 19 de 20 direcciones |
| Reparto de las frases entre los segmentos | Atención de la capa 4 del decodificador, con el ajuste de cabezas 16 y los ajustes `s`, `p` y `b` del estudio | Atención de la capa 4 del decodificador promediada sobre sus cabezas, con preferencia por cortar después de un signo de puntuación; por longitud en NLLB-200 y M2M100 |
| Lo que se ejecuta a la vez | Una hora de subtítulos y frases de prueba | Bloques de como máximo `BLOCK_UNITS` fragmentos de una solicitud y un idioma |
| Otros idiomas | No medidos | NLLB-200 y M2M100 para cualquier par de los idiomas de `ENGINE_LANGUAGES`, o un archivo de rutas que combine modelos |

## Antes de confiar en estas cifras

Las limitaciones del estudio se aplican a esta decisión: cinco idiomas, 30 frases por dirección para la calidad, solo procesadores, una sola máquina de pruebas cuyos núcleos son más rápidos que los de la máquina para la que planificó el estudio, y memoria muestreada. Se describen en la [Visión general del estudio](page:studies/overview). El orden entre los motores se mantiene en otra máquina; las velocidades absolutas, no. Mida su propia máquina antes de fijar a mano las ranuras y los hilos.
