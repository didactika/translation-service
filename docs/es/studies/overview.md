---
title: Visión general del estudio
summary: Por qué se hizo el estudio en el que se basan el modelo y los ajustes predeterminados del servicio, la máquina y las frases que usó, qué significa cada una de sus cifras, sus limitaciones y un resumen de sus resultados.
order: 10
---

El modelo predeterminado del servicio, la forma en que reparte las frases traducidas entre los segmentos con tiempos y la forma en que usa el procesador no se eligieron por intuición. Proceden de un estudio que comparó motores de traducción en procesadores, sin tarjeta gráfica, dentro de un estudio más amplio de varias cargas de procesamiento en procesadores. Esta sección presenta la parte de traducción: qué se midió, cómo, todas las cifras que produjo y la configuración que el servicio usa por defecto a partir de ellas.

Esta página explica las condiciones y el vocabulario que usan las demás páginas de la sección.

## Por qué se hizo el estudio

El servicio tiene que traducir en máquinas sin tarjeta gráfica y con una cantidad fija de memoria, junto a otras cargas que comparten la misma máquina. Antes del estudio, la traducción usaba Argos Translate, una frase cada vez; estas páginas llaman a esa configuración la *configuración en uso antes del estudio*. El estudio se propuso responder a estas preguntas:

| Pregunta | Página |
|---|---|
| Qué motor traduce mejor en el tiempo y la memoria disponibles, y si un modelo de lenguaje supera a un modelo de traducción | [Motores de traducción](page:studies/translation-engines) |
| Si traducir en dos pasos a través de un tercer idioma supera a traducir de forma directa | [Rutas](page:studies/routes) |
| Cómo repartir una frase traducida entre los segmentos con tiempos de los que procede | [Alineación de segmentos](page:studies/segment-alignment) |
| Cuántas traducciones ejecutar a la vez, con cuántos hilos y con qué tamaño de lote, y cómo se comporta la traducción junto a otra carga | [Workers y lotes](page:studies/workers-and-batches) |
| Cómo usa el motor del servicio 8 núcleos y 3.5 GiB: ranuras e hilos, lotes, memoria, hilos en reposo y el worker | [Eficiencia del motor](page:studies/engine-efficiency) |
| Qué configuración se deriva de todo ello y cómo se corresponde con este servicio | [Configuración recomendada](page:studies/recommended-configuration) |

En estas páginas, un *motor* es un modelo ejecutado de una forma determinada: el mismo modelo con otro entorno de ejecución u otros ajustes es otro motor.

## El equipo de pruebas

| Elemento | Valor |
|---|---|
| Procesador | Intel Core i9-14900KF, 32 hilos |
| Memoria | 64 GB |
| Tarjeta gráfica | No se usó ninguna |
| Sistema | Docker sobre WSL2 |
| Contenedor de la traducción | 8 núcleos (núcleos 20 a 27), 4 GB, sin intercambio |
| Contenedor de otra carga intensiva en procesador, en ejecución al mismo tiempo en la prueba de carga | 20 núcleos (núcleos 0 a 19), 8 GB, sin intercambio |
| Núcleos libres | 2, para descargas y trabajo auxiliar |
| Memoria reservada para el resto de un despliegue (API, colas, bases de datos) | 1.5 GB |

Los límites de los contenedores no son los de la máquina de pruebas. Son los de la máquina para la que planificó el estudio: 30 núcleos, 12 GB de memoria y sin tarjeta gráfica. Todos los motores de traducción se ejecutaron con 8 hilos, salvo que una tabla indique lo contrario.

## Las frases

| Conjunto | Tamaño | Uso |
|---|---|---|
| Frases de prueba de FLoRes-200 (la parte `devtest`), con traducciones humanas | Las mismas 30 frases por dirección para todos los motores, 600 por motor | Calidad: chrF++, COMET y BLEU de cada motor |
| El mismo conjunto, con más frases | 200 o 30 frases por dirección, según el motor | Velocidad de cada motor, sobre todas las frases que tradujo |
| El mismo conjunto | 400 frases por dirección | El estudio de rutas |
| Un conjunto real de segmentos con tiempos | 1,960 fragmentos en 828 grupos | Alineación de segmentos |
| Los segmentos con tiempos del conjunto público FLEURS | 1,092 fragmentos en 460 grupos | Alineación de segmentos |
| Un conjunto de prueba en español de segmentos con tiempos que abarcan una hora | 791 segmentos, 9,163 palabras | Workers y lotes |
| Segmentos con tiempos traducidos mientras otra carga mantenía ocupados los demás núcleos | Seis configuraciones de la otra carga | La prueba de carga |

Una *dirección* es un par ordenado de idiomas, como del español al inglés. Entre inglés, español, francés, italiano y portugués hay 20 direcciones.

## Qué significa cada cifra

| Cifra | Unidad | Cómo la calculó el estudio |
|---|---|---|
| chrF++ | 0 a 100 | Cuántos caracteres y palabras de la traducción coinciden con la traducción humana, calculado con la biblioteca `sacrebleu` como chrF con orden de palabra 2. Más alto es mejor |
| COMET | 0 a 100 | Una puntuación que asigna un modelo entrenado con valoraciones humanas de traducciones (`wmt22-comet-da`), a partir de la frase original, la traducción y la traducción humana. Más alto es mejor |
| BLEU | 0 a 100 | Cuántas secuencias de palabras de la traducción aparecen en la traducción humana, calculado con `sacrebleu`. Más alto es mejor |
| Palabras por segundo | palabras/s | Las palabras de las frases traducidas, divididas entre los segundos que tardó el motor |
| Minutos para 7,200 palabras a 4 idiomas | minutos | Un contenido de referencia de 7,200 palabras; a cuatro idiomas, son 28,800 palabras. Minutos = 28,800 ÷ palabras por segundo ÷ 60 |
| Memoria máxima | MB o GB | La memoria residente más alta del proceso, o de todos sus procesos en un entorno de ejecución que funciona como servidor, muestreada cada 0.2 segundos. GB son los MB divididos entre 1024 |
| Carga del modelo | segundos | Tiempo para cargar el modelo en memoria, medido aparte de la traducción |
| Peor dirección | COMET | La dirección en la que un motor obtuvo su COMET más bajo |
| Proporción de remuestreos por encima del líder | 0 a 1 | En el estudio de rutas: las frases se volvieron a extraer al azar 1,000 veces, y esta es la proporción de esas extracciones en las que una ruta obtuvo más chrF++ por frase que la mejor ruta de su dirección. No es una proporción de frases |
| Palabras fuera de su segmento | % | En la alineación de segmentos: la proporción de las palabras de una traducción colocadas en un segmento distinto del suyo |
| F1 de los cortes | % | En la alineación de segmentos: lo bien que coinciden los cortes entre segmentos con los correctos, combinando en una sola cifra los cortes que faltan y los erróneos; 100 % es perfecto |

El estudio considera no concluyente una diferencia de menos de un punto.

## Resumen de los resultados

<img src="asset:study-translation-engines-es.svg" alt="Calidad, velocidad y memoria máxima de cada motor de traducción en su mejor configuración medida" width="1032" height="424" />

*Cada motor en su mejor configuración medida, en la máquina de pruebas con 8 núcleos y sin tarjeta gráfica. COMET sobre las mismas 30 frases por dirección en las 20 direcciones entre inglés, español, francés, italiano y portugués; velocidad sobre todas las frases que tradujo cada motor. El eje de calidad empieza en 84. La primera fila es el valor predeterminado del servicio; la última, la configuración en uso antes del estudio.*

La primera tabla compara la configuración predeterminada del servicio con la configuración en uso antes del estudio. Ambas se midieron con 8 hilos, en el contenedor de 8 núcleos y 4 GB.

| | Configuración en uso antes del estudio | Predeterminada |
|---|---|---|
| Motor | Argos Translate, una frase cada vez | OPUS-MT tc-bible-big, dos modelos, CTranslate2 con pesos int8, por lotes |
| COMET | 84.8 | 87.4 |
| chrF++ | 55.2 | 57.9 |
| BLEU | 28.2 | 32.9 |
| Palabras por segundo | 8 | 171 |
| Minutos para 7,200 palabras a 4 idiomas | 60.0 | 2.8 |
| Memoria máxima | 1.6 GB | 2.6 GB |
| Licencia | MIT / CC0 | Apache 2.0 |

La segunda tabla da la respuesta a cada pregunta, con la página que contiene las cifras.

| Pregunta | Resultado | Valor predeterminado del servicio | Página |
|---|---|---|---|
| Motor | De los doce motores que terminaron, OPUS-MT quedó a 0.3 puntos de COMET del mejor (87.4 frente a 87.7 de SalamandraTA 2B) y fue con diferencia el más rápido entre los de calidad parecida (171 palabras por segundo) | OPUS-MT es el modelo predeterminado | [Motores de traducción](page:studies/translation-engines) |
| Modelos de lenguaje | SalamandraTA 2B (COMET 87.7) y TranslateGemma 4B (87.6) igualan a OPUS-MT (87.4) y son de 9 a 19 veces más lentos | No se usan | [Motores de traducción](page:studies/translation-engines) |
| Rutas | Una ruta en dos pasos obtuvo el chrF++ más alto en 4 de las 20 direcciones, por menos de un punto, lo que el propio estudio califica de no concluyente. En las otras 16 lideró la ruta directa | Un modelo por par, directo | [Rutas](page:studies/routes) |
| Alineación de segmentos | Con la atención del modelo, las palabras colocadas fuera de su propio segmento bajaron del 3.88 % al 1.43 % en el conjunto real de segmentos con tiempos | Las frases se reparten entre los segmentos por atención | [Alineación de segmentos](page:studies/segment-alignment) |
| Workers | Cuatro traducciones a la vez con 2 hilos cada una y lotes de 512 tokens tradujeron una hora de segmentos con tiempos a cuatro idiomas en 50.6 segundos con 1.94 GB, frente a 108.4 segundos y 2.23 GB con una traducción de 8 hilos | Varias traducciones a la vez, con pocos hilos cada una | [Workers y lotes](page:studies/workers-and-batches) |
| Prueba de carga | Junto a otra carga intensiva en procesador, la traducción mantuvo 200 palabras por segundo con 2.0 GB muestreados | La traducción cabe junto a otra carga en la misma máquina | [Workers y lotes](page:studies/workers-and-batches) |

## Limitaciones del estudio

- **Cinco idiomas.** Solo se midieron las 20 direcciones entre inglés, español, francés, italiano y portugués. El estudio no aporta nada sobre otros idiomas, incluidos los que acepta un modelo de muchos a muchos.
- **Muestras pequeñas para la calidad.** La calidad procede de 30 frases por dirección. Las diferencias de menos de un punto no son concluyentes.
- **Muestras distintas para la velocidad.** La velocidad se midió sobre 200 frases por dirección en unos motores y sobre 30 en otros.
- **Solo procesadores.** Ninguna cifra se aplica a una máquina con tarjeta gráfica.
- **La máquina de pruebas.** Sus núcleos son más rápidos que los de la máquina para la que planificó el estudio, y son de dos tipos. Las velocidades absolutas serán distintas en otra máquina; el orden entre los motores, no.
- **Memoria muestreada.** La memoria se muestreó cada 0.2 segundos, así que los picos breves se escapan. El estudio no recomienda una configuración cuya memoria quede a menos de 1.5 GB del límite de su contenedor.
- **Picos por encima del contenedor.** Algunos picos superan los 4 GB del contenedor de traducción: TranslateGemma 4B (4.3 GB), Argos Translate con todos los modelos cargados (4.9 GB) y cuatro traducciones a la vez con lotes de 2048 tokens (6.15 GB). Sus resultados no registran ningún fallo por falta de memoria.
- **COMET incompleto en las rutas.** En el estudio de rutas, el COMET se calculó solo para algunas rutas; la comparación de rutas se basa en chrF++.
