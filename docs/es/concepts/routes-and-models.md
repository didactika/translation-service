---
title: Rutas y modelos
summary: Qué es una ruta, cómo elige el motor la ruta de cada par de idiomas, los modelos que incluye, qué son CTranslate2 e int8, la licencia de cada modelo y cómo entran los modelos en la imagen.
order: 30
---

El motor de traducción no traduce con un único modelo para todo. Mantiene un *catálogo*: una lista de modelos y, para cada par de idiomas que traduce, la *ruta* que indica qué modelo atiende ese par. Esta página explica las rutas, los modelos que incluye el motor y cómo se ejecutan.

## Rutas

Una ruta consta de cuatro valores:

| Campo | Significado | Ejemplo |
|---|---|---|
| `source` | El idioma desde el que traduce | `es` |
| `target` | El idioma al que traduce | `en` |
| `model` | El nombre, en el catálogo, del modelo que traduce el par | `from_romance` |
| `score` | Un número que indica lo bien que el modelo traduce el par, o `null` | `null` |

`GET /v1/routes` enumera todas las rutas del motor:

```json
{
  "items": [
    { "source": "en", "target": "es", "model": "to_romance", "score": null },
    { "source": "es", "target": "en", "model": "from_romance", "score": null }
  ]
}
```

`GET /v1/languages` da la misma información por idioma: cada idioma con los idiomas a los que traduce.

Cuando se planifica una solicitud, cada fragmento toma la ruta de su propio idioma al idioma de destino. Las rutas que usa cada idioma de una solicitud se enumeran en su `routes`, y el resultado de cada idioma también las indica.

Cada ruta es un solo modelo: el motor nunca traduce en dos pasos a través de un tercer idioma. El [estudio de rutas](page:studies/routes) midió las rutas en dos pasos y explica por qué.

## Puntuaciones y la mejor ruta

Un archivo de rutas puede asignar el mismo par a varios modelos, cada uno con una puntuación. El motor conserva una ruta por par: la de mayor puntuación. Una ruta sin puntuación cuenta como 0 y, cuando dos rutas tienen la misma puntuación, se conserva la primera del archivo.

La puntuación es la medida que usted elija, expresada de la misma forma en todas las rutas: el motor se limita a comparar los números. El motor la describe como la puntuación que obtuvo una ruta sobre un conjunto fijo de textos; el ejemplo de su código usa `55.9`. Las rutas incorporadas no tienen puntuación (`null`), porque cada elección incorporada asigna a cada par una sola ruta. [Añadir modelos y rutas propios](page:guides/add-your-own-models-and-routes) muestra un archivo de rutas.

## Los modelos incorporados

`ENGINE_MODEL` elige uno de cinco catálogos incorporados. La imagen del motor se construye con los modelos de esa elección en su interior. [Referencia de modelos](page:reference/models) da todos los detalles de cada modelo.

| `ENGINE_MODEL` | Modelos | Idiomas |
|---|---|---|
| `opus-mt` (valor predeterminado) | OPUS-MT tc-bible-big, una pareja de modelos | Los 20 pares de inglés, español, francés, italiano y portugués |
| `nllb-200-600m` | NLLB-200 distilled 600M | Todos los pares de los idiomas de `ENGINE_LANGUAGES` |
| `nllb-200-1.3b` | NLLB-200 distilled 1.3B | Los mismos |
| `m2m100-418m` | M2M100 418M | Los mismos |
| `m2m100-1.2b` | M2M100 1.2B | Los mismos |

Un sexto valor, `fake`, ejecuta un modelo sin pesos que escribe cada palabra precedida del idioma de destino (`en:hola`). Está pensado para las pruebas.

### OPUS-MT, una pareja de modelos

OPUS-MT es una familia de modelos de traducción que `Helsinki-NLP` publica en Hugging Face. El motor usa dos modelos de la serie «tc-bible-big»:

| Nombre en el catálogo | Repositorio | Traduce |
|---|---|---|
| `to_romance` | `Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc` | Del alemán, el inglés, el francés, el portugués y el español a las lenguas romances |
| `from_romance` | `Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa` | De las lenguas romances al alemán, el inglés, el francés, el portugués y el español |

Entre el español, el francés y el portugués pueden traducir los dos modelos; el catálogo asigna cada par a uno de ellos. Al modelo se le indica el idioma de destino con una etiqueta delante del texto, como `>>spa<<` para el español.

| Desde \ hacia | `en` | `es` | `fr` | `it` | `pt` |
|---|---|---|---|---|---|
| `en` | | `to_romance` | `to_romance` | `to_romance` | `to_romance` |
| `es` | `from_romance` | | `to_romance` | `to_romance` | `to_romance` |
| `fr` | `from_romance` | `from_romance` | | `to_romance` | `to_romance` |
| `it` | `from_romance` | `from_romance` | `from_romance` | | `from_romance` |
| `pt` | `from_romance` | `to_romance` | `to_romance` | `to_romance` | |

OPUS-MT es el único modelo incorporado que devuelve su *atención*: qué palabras del original miró mientras escribía cada palabra traducida. El motor la usa para repartir una frase traducida entre los segmentos de los subtítulos; véase [Segmentos y alineación](page:concepts/segments-and-alignment).

### NLLB-200 y M2M100, modelos de muchos a muchos

NLLB-200 y M2M100 son modelos *de muchos a muchos*: un solo modelo traduce entre dos cualesquiera de sus idiomas. Sus repositorios en Hugging Face pertenecen a `facebook`. NLLB-200 conoce 200 idiomas y M2M100, 100.

Con uno de ellos, `ENGINE_LANGUAGES` enumera los idiomas entre los que traducir (`en,es,fr,it,pt` por defecto), y el catálogo tiene una ruta para cada par ordenado de ellos: 20 rutas para cinco idiomas, 30 para seis. El motor indica al modelo el idioma de origen a través de su tokenizador y el idioma de destino como primera palabra de la traducción.

Estos modelos no devuelven su atención. Una frase traducida se reparte entre sus segmentos según la longitud.

## Cómo se ejecutan los modelos

| Término | Significado |
|---|---|
| CTranslate2 | Una biblioteca que ejecuta modelos de traducción con rapidez en procesadores. Todos los modelos incorporados se ejecutan con ella |
| int8 | Los pesos se guardan como números enteros de 8 bits en lugar de números decimales de 32 bits. Esta *cuantización* ocupa menos memoria y es más rápida. El motor carga todos los modelos con `compute_type` `int8` en el procesador |
| Tokenizador | La parte de un modelo que corta un texto en *tokens*, los trozos de palabras que el modelo lee y escribe |
| *Beam* | El número de traducciones alternativas que un modelo mantiene abiertas mientras escribe. El motor usa un beam de 4 |

Cada traducción tiene como máximo 256 tokens. Los textos más largos se cortan en trozos de como máximo 220 caracteres antes de llegar al modelo, y los trozos traducidos se vuelven a unir.

Los fragmentos de una llamada se traducen juntos en *lotes*. El tamaño de un lote se cuenta en tokens: 2048 para OPUS-MT, 1024 para NLLB-200 600M y M2M100 418M, y 512 para NLLB-200 1.3B y M2M100 1.2B, salvo que `ENGINE_BATCH_TOKENS` fije otro valor para todos los modelos.

## Los modelos dentro de la imagen

Los pesos de los modelos se incluyen en la imagen del motor cuando se construye, de modo que el motor nunca descarga nada mientras trabaja:

- Los modelos OPUS-MT se descargan de sus repositorios en una revisión exacta y se convierten a CTranslate2 con pesos int8, conservando la atención de la capa 4 del decodificador para la alineación.
- Los modelos NLLB-200 y M2M100 se descargan ya convertidos a CTranslate2 con pesos int8, desde repositorios que publican esas conversiones, con el tokenizador del repositorio del modelo original. Ambos quedan fijados en una revisión exacta.

Cada modelo reside en su propia carpeta bajo `MODEL_DIR` (`/models` en la imagen), con una marca de la revisión que contiene. Una carpeta que ya contiene la revisión correcta se usa tal cual y no se pide nada a la red. Para cambiar el modelo, vuelva a construir la imagen; véase [Elegir un modelo](page:guides/choose-a-model).

## Licencias

| Modelo | Licencia |
|---|---|
| OPUS-MT tc-bible-big | Apache-2.0 |
| NLLB-200 (600M y 1.3B) | CC BY-NC 4.0: no apto para uso comercial |
| M2M100 (418M y 1.2B) | MIT |

> [!WARNING]
> NLLB-200 tiene licencia CC BY-NC 4.0: no puede usarse con fines comerciales. Compruebe la licencia de cada modelo que incluya en el motor, también la de los modelos de un archivo de rutas propio.

El propio servicio tiene licencia Apache-2.0.
