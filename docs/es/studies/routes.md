---
title: Rutas
summary: Si traducir de forma directa o en dos pasos a través de un tercer idioma da mejores traducciones con los dos modelos OPUS-MT, con la tabla completa de las 20 direcciones, lo que se concluyó y lo que no.
order: 30
---

El modelo predeterminado del servicio es una pareja de modelos OPUS-MT. Entre algunos idiomas pueden traducir los dos modelos, y cualquier par puede traducirse también en dos pasos, a través de un tercer idioma: del español al inglés y después del inglés al portugués, en lugar de directamente del español al portugués. Esta página presenta el estudio que comparó esas *rutas*.

## Qué se midió

| Condición | Valor |
|---|---|
| Modelos | Los dos modelos OPUS-MT tc-bible-big del servicio: `to_romance`, del alemán, el inglés, el francés, el portugués y el español a las lenguas romances, y `from_romance`, de las lenguas romances al alemán, el inglés, el francés, el portugués y el español |
| Frases | 400 frases por dirección del conjunto de prueba FLoRes-200, con sus traducciones humanas |
| Máquina | La máquina de pruebas del estudio, un Intel Core i9-14900KF sin tarjeta gráfica |
| Direcciones | Los 20 pares ordenados de inglés, español, francés, italiano y portugués |
| Rutas | Cada dirección de forma directa con cada modelo que la cubre, y en dos pasos a través de cada uno de los otros tres idiomas |
| Medidas | chrF++ y BLEU de todas las rutas; COMET de algunas rutas; los segundos que tardó cada ruta en las 400 frases |

El *líder* de una dirección es la ruta con el chrF++ más alto. Para cada una de las demás rutas, el estudio volvió a extraer las frases al azar 1,000 veces y contó la proporción de extracciones en las que esa ruta obtuvo más chrF++ por frase que el líder. Una proporción cercana a 0 significa que la ruta casi nunca superó al líder; cuanto más alta es la proporción, más cerca está la ruta del líder. No es una proporción de frases.

El COMET, la puntuación de un modelo entrenado con valoraciones humanas, se calculó solo para las rutas directas de las direcciones que cubren los dos modelos, y para el líder cuando lidera una ruta en dos pasos. Por tanto, la comparación de rutas se basa en chrF++, que mide cuántos caracteres y palabras de una traducción coinciden con la traducción humana.

## El resultado por dirección

| Dirección | Modelo que usa el motor | Mejor ruta directa (chrF++) | Mejor ruta en dos pasos (chrF++) | chrF++ más alto | Ventaja de la ruta en dos pasos |
|---|---|---|---|---|---|
| es → pt | `to_romance` | `to_romance`, 53.25 | a través del inglés, 53.66 | dos pasos, a través del inglés | 0.41 |
| es → fr | `to_romance` | `to_romance`, 55.34 | a través del inglés, 55.09 | directa | — |
| es → it | `to_romance` | `to_romance`, 49.96 | a través del francés, 50.12 | dos pasos, a través del francés | 0.16 |
| es → en | `from_romance` | `from_romance`, 56.29 | a través del portugués, 55.42 | directa | — |
| pt → es | `to_romance` | `to_romance`, 50.87 | a través del francés, 50.25 | directa | — |
| pt → fr | `to_romance` | `to_romance`, 62.99 | a través del inglés, 62.53 | directa | — |
| pt → it | `to_romance` | `to_romance`, 53.83 | a través del español, 53.58 | directa | — |
| pt → en | `from_romance` | `from_romance`, 69.7 | a través del español, 68.04 | directa | — |
| fr → es | `from_romance` | `to_romance`, 50.48 | a través del italiano, 49.93 | directa | — |
| fr → pt | `to_romance` | `to_romance`, 60.59 | a través del inglés, 60.51 | directa | — |
| fr → it | `to_romance` | `to_romance`, 54.53 | a través del español, 54.13 | directa | — |
| fr → en | `from_romance` | `from_romance`, 66.33 | a través del español, 64.05 | directa | — |
| it → es | `from_romance` | `from_romance`, 49.05 | a través del francés, 49.18 | dos pasos, a través del francés | 0.13 |
| it → pt | `from_romance` | `from_romance`, 55.21 | a través del inglés, 55.82 | dos pasos, a través del inglés | 0.61 |
| it → fr | `from_romance` | `from_romance`, 57.71 | a través del inglés, 57.63 | directa | — |
| it → en | `from_romance` | `from_romance`, 59.03 | a través del francés, 57.78 | directa | — |
| en → es | `to_romance` | `to_romance`, 52.87 | a través del portugués, 51.88 | directa | — |
| en → pt | `to_romance` | `to_romance`, 69.62 | a través del español, 67.78 | directa | — |
| en → fr | `to_romance` | `to_romance`, 69.47 | a través del español, 67.11 | directa | — |
| en → it | `to_romance` | `to_romance`, 57.05 | a través del francés, 56.02 | directa | — |

## Lo que se concluyó

- **En 16 de las 20 direcciones, la mejor ruta directa obtuvo el chrF++ más alto.**
- **En 4 direcciones, una ruta en dos pasos obtuvo el chrF++ más alto, por menos de un punto:** del español al portugués a través del inglés (53.66 frente a 53.25 en directo), del español al italiano a través del francés (50.12 frente a 49.96), del italiano al español a través del francés (49.18 frente a 49.05) y del italiano al portugués a través del inglés (55.82 frente a 55.21). El propio estudio indica que las diferencias de menos de un punto no son concluyentes.
- En esas cuatro direcciones se calculó el COMET del líder en dos pasos y de la mejor ruta directa. En todas ellas, el COMET de la ruta en dos pasos es el más bajo: 86.75 frente a 87.43, 86.42 frente a 86.71, 85.13 frente a 85.57 y 87.15 frente a 87.57.
- Una ruta en dos pasos traduce cada frase dos veces.

## Lo que no se concluyó

- Que traducir en dos pasos sea mejor en algunas direcciones. Los márgenes están por debajo de un punto de chrF++, y el COMET no se calculó para todas las rutas.
- Nada sobre otros idiomas u otros modelos: solo se midieron los dos modelos OPUS-MT y los cinco idiomas.

## Lo que hace el servicio

El motor traduce cada par con un solo modelo, de forma directa; no tiene rutas en dos pasos. Con el modelo predeterminado usa un modelo fijo para cada dirección, que aparece en la segunda columna de la tabla anterior. Ese modelo es la mejor ruta directa del estudio en 19 de las 20 direcciones. Del francés al español, el motor usa `from_romance`, cuyo chrF++ está 0.03 puntos por debajo del de `to_romance` (50.45 frente a 50.48); su proporción de extracciones por encima del líder es 0.663, y su COMET es el más alto de los dos, 85.39 frente a 85.26.

## Todas las rutas

Todas las rutas de todas las direcciones, con su chrF++, su BLEU y su COMET, los segundos que tardó en las 400 frases, su proporción de extracciones por encima del líder de su dirección y si es el líder. Un guion en la columna de COMET significa que el estudio no lo calculó para esa ruta.

| Dirección | Ruta | chrF++ | BLEU | COMET | Segundos para 400 frases | Proporción de remuestreos por encima del líder | Líder |
|---|---|---|---|---|---|---|---|
| es → pt | Directa, `to_romance` | 53.25 | 25.91 | 87.43 | 29.2 | 0.257 |  |
| es → pt | Directa, `from_romance` | 52.96 | 25.42 | 87.32 | 29.8 | 0.052 |  |
| es → pt | En dos pasos, a través del inglés | 53.66 | 26.81 | 86.75 | 29.9 | — | sí |
| es → pt | En dos pasos, a través del italiano | 53.3 | 26.69 | 86.75 | 30.5 | 0.147 |  |
| es → pt | En dos pasos, a través del francés | 53.59 | 27.19 | 86.88 | 57.4 | 0.325 |  |
| es → fr | Directa, `to_romance` | 55.34 | 28.23 | 84.55 | 62.8 | — | sí |
| es → fr | Directa, `from_romance` | 54.73 | 27.55 | 84.57 | 35.1 | 0.024 |  |
| es → fr | En dos pasos, a través del italiano | 54.16 | 27.31 | 83.96 | 33.4 | 0 |  |
| es → fr | En dos pasos, a través del portugués | 54.85 | 28 | 84.19 | 50 | 0.087 |  |
| es → fr | En dos pasos, a través del inglés | 55.09 | 28.5 | 84.16 | 44.8 | 0.401 |  |
| es → it | Directa, `to_romance` | 49.96 | 22.1 | 86.71 | 61.9 | 0.317 |  |
| es → it | En dos pasos, a través del portugués | 49.4 | 21.57 | 86.51 | 54.1 | 0.01 |  |
| es → it | En dos pasos, a través del francés | 50.12 | 22.62 | 86.42 | 71.5 | — | sí |
| es → it | En dos pasos, a través del inglés | 49.9 | 22.44 | 86.21 | 67.9 | 0.201 |  |
| es → en | Directa, `from_romance` | 56.29 | 27.17 | 86.28 | 26.9 | — | sí |
| es → en | En dos pasos, a través del portugués | 55.42 | 26.36 | 85.87 | 23.5 | 0 |  |
| es → en | En dos pasos, a través del francés | 55.19 | 26.54 | 85.83 | 28.2 | 0.001 |  |
| es → en | En dos pasos, a través del italiano | 55.31 | 26.38 | 85.63 | 41.9 | 0 |  |
| pt → es | Directa, `from_romance` | 50.61 | 24.67 | 85.97 | 28.4 | 0.128 |  |
| pt → es | Directa, `to_romance` | 50.87 | 24.85 | 85.88 | 54.3 | — | sí |
| pt → es | En dos pasos, a través del francés | 50.25 | 24.79 | — | 28.7 | 0.008 |  |
| pt → es | En dos pasos, a través del italiano | 50.16 | 24.28 | — | 51.1 | 0.002 |  |
| pt → es | En dos pasos, a través del inglés | 50.2 | 24.03 | — | 31.5 | 0.001 |  |
| pt → fr | Directa, `to_romance` | 62.99 | 40.76 | 86.04 | 57.3 | — | sí |
| pt → fr | Directa, `from_romance` | 62.39 | 39.66 | 85.94 | 33.6 | 0.043 |  |
| pt → fr | En dos pasos, a través del español | 62.12 | 39.84 | — | 54 | 0 |  |
| pt → fr | En dos pasos, a través del italiano | 61.68 | 38.79 | — | 31.4 | 0 |  |
| pt → fr | En dos pasos, a través del inglés | 62.53 | 40.28 | — | 44.7 | 0.319 |  |
| pt → it | Directa, `to_romance` | 53.83 | 27.02 | — | 54.6 | — | sí |
| pt → it | En dos pasos, a través del español | 53.58 | 27.07 | — | 33.2 | 0.155 |  |
| pt → it | En dos pasos, a través del francés | 53.17 | 26.21 | — | 57.2 | 0.009 |  |
| pt → it | En dos pasos, a través del inglés | 53.33 | 26.65 | — | 62 | 0.079 |  |
| pt → en | Directa, `from_romance` | 69.7 | 48.06 | — | 25.3 | — | sí |
| pt → en | En dos pasos, a través del español | 68.04 | 45.87 | — | 22.7 | 0 |  |
| pt → en | En dos pasos, a través del francés | 66.06 | 43.5 | — | 22.9 | 0 |  |
| pt → en | En dos pasos, a través del italiano | 66.37 | 43.87 | — | 43.8 | 0 |  |
| fr → es | Directa, `to_romance` | 50.48 | 24.2 | 85.26 | 48.8 | — | sí |
| fr → es | Directa, `from_romance` | 50.45 | 23.93 | 85.39 | 29.7 | 0.663 |  |
| fr → es | En dos pasos, a través del portugués | 49.82 | 23.52 | — | 25.9 | 0.01 |  |
| fr → es | En dos pasos, a través del italiano | 49.93 | 23.66 | — | 46.1 | 0.013 |  |
| fr → es | En dos pasos, a través del inglés | 49.84 | 23.73 | — | 28.8 | 0.025 |  |
| fr → pt | Directa, `to_romance` | 60.59 | 37.37 | 88.03 | 54.2 | — | sí |
| fr → pt | Directa, `from_romance` | 60.34 | 36.82 | 87.83 | 31.1 | 0.112 |  |
| fr → pt | En dos pasos, a través del español | 59.76 | 36.52 | — | 46.9 | 0.001 |  |
| fr → pt | En dos pasos, a través del italiano | 59.37 | 35.98 | — | 26.7 | 0 |  |
| fr → pt | En dos pasos, a través del inglés | 60.51 | 37.34 | — | 37.6 | 0.409 |  |
| fr → it | Directa, `to_romance` | 54.53 | 27.94 | — | 53.7 | — | sí |
| fr → it | En dos pasos, a través del español | 54.13 | 27.61 | — | 31.3 | 0.093 |  |
| fr → it | En dos pasos, a través del portugués | 53.73 | 27.09 | — | 57.5 | 0 |  |
| fr → it | En dos pasos, a través del inglés | 53.91 | 27.18 | — | 61.2 | 0.023 |  |
| fr → en | Directa, `from_romance` | 66.33 | 43.49 | — | 27.5 | — | sí |
| fr → en | En dos pasos, a través del español | 64.05 | 40.63 | — | 23.1 | 0 |  |
| fr → en | En dos pasos, a través del portugués | 63.98 | 40.7 | — | 23.4 | 0 |  |
| fr → en | En dos pasos, a través del italiano | 63.69 | 40.05 | — | 40 | 0 |  |
| it → es | Directa, `from_romance` | 49.05 | 22.33 | 85.57 | 42.7 | 0.289 |  |
| it → es | En dos pasos, a través del portugués | 48.79 | 22.34 | — | 24.2 | 0.076 |  |
| it → es | En dos pasos, a través del francés | 49.18 | 22.64 | 85.13 | 39.5 | — | sí |
| it → es | En dos pasos, a través del inglés | 49.01 | 22.47 | — | 36.1 | 0.461 |  |
| it → pt | Directa, `from_romance` | 55.21 | 28.94 | 87.57 | 38.5 | 0.071 |  |
| it → pt | En dos pasos, a través del español | 55.14 | 29.1 | — | 47 | 0.018 |  |
| it → pt | En dos pasos, a través del francés | 55.28 | 29.69 | — | 49.9 | 0.033 |  |
| it → pt | En dos pasos, a través del inglés | 55.82 | 30.54 | 87.15 | 45.2 | — | sí |
| it → fr | Directa, `from_romance` | 57.71 | 32.28 | — | 72.8 | — | sí |
| it → fr | En dos pasos, a través del español | 57.03 | 31.87 | — | 47.8 | 0.011 |  |
| it → fr | En dos pasos, a través del portugués | 57.21 | 32.13 | — | 58.9 | 0.099 |  |
| it → fr | En dos pasos, a través del inglés | 57.63 | 32.47 | — | 71.3 | 0.401 |  |
| it → en | Directa, `from_romance` | 59.03 | 32.22 | — | 72 | — | sí |
| it → en | En dos pasos, a través del español | 57.58 | 30.16 | — | 23.5 | 0 |  |
| it → en | En dos pasos, a través del portugués | 57.46 | 30.34 | — | 24.7 | 0 |  |
| it → en | En dos pasos, a través del francés | 57.78 | 30.92 | — | 40.2 | 0 |  |
| en → es | Directa, `to_romance` | 52.87 | 26.88 | — | 28.2 | — | sí |
| en → es | En dos pasos, a través del portugués | 51.88 | 25.71 | — | 28.2 | 0 |  |
| en → es | En dos pasos, a través del italiano | 51.57 | 25.39 | — | 25.7 | 0 |  |
| en → es | En dos pasos, a través del francés | 51.75 | 26 | — | 44.2 | 0 |  |
| en → pt | Directa, `to_romance` | 69.62 | 50.21 | — | 26.5 | — | sí |
| en → pt | En dos pasos, a través del español | 67.78 | 47.54 | — | 46.3 | 0 |  |
| en → pt | En dos pasos, a través del italiano | 65.78 | 44.21 | — | 25.3 | 0 |  |
| en → pt | En dos pasos, a través del francés | 66.12 | 45.06 | — | 41.4 | 0 |  |
| en → fr | Directa, `to_romance` | 69.47 | 49.76 | — | 39.6 | — | sí |
| en → fr | En dos pasos, a través del español | 67.11 | 46.85 | — | 43 | 0 |  |
| en → fr | En dos pasos, a través del italiano | 66.07 | 44.92 | — | 29.6 | 0 |  |
| en → fr | En dos pasos, a través del portugués | 66.44 | 45.9 | — | 60.8 | 0 |  |
| en → it | Directa, `to_romance` | 57.05 | 30.71 | — | 36.6 | — | sí |
| en → it | En dos pasos, a través del español | 55.83 | 29.32 | — | 34.8 | 0 |  |
| en → it | En dos pasos, a través del portugués | 55.96 | 29.65 | — | 50.8 | 0 |  |
| en → it | En dos pasos, a través del francés | 56.02 | 29.45 | — | 49.1 | 0 |  |
