---
title: Añadir modelos y rutas propios
summary: Cómo escribir un archivo de rutas que nombre sus propios modelos, combine varios modelos y asigne cada par de idiomas al modelo con mejor puntuación, y cómo construir el motor con él.
order: 90
---

Las elecciones incorporadas de `ENGINE_MODEL` atienden todos los pares con un solo modelo, o con una pareja de modelos OPUS-MT. Un *archivo de rutas* sustituye esa elección: enumera los modelos del motor y la ruta de cada par, y puede asignar el mismo par a varios modelos con una puntuación, de modo que lo atienda el mejor. Esta guía escribe uno y construye el motor con él.

## Cuándo usar un archivo de rutas

- Para añadir idiomas a OPUS-MT con un modelo de muchos a muchos, conservando OPUS-MT para sus cinco idiomas.
- Para usar un modelo OPUS-MT, o un modelo NLLB-200 o M2M100 convertido, que no está incorporado.
- Para asignar un par al modelo que mejor puntuó con sus propios textos.
- Para usar un idioma de NLLB-200 cuyo código no conoce el motor.

## El archivo

Un archivo de rutas es un JSON con dos listas, `models` y `routes`:

```json
{
  "models": [
    {
      "name": "to_romance",
      "adapter": "opus-mt",
      "repository": "Helsinki-NLP/opus-mt-tc-bible-big-deu_eng_fra_por_spa-itc",
      "revision": "1159ef376d48fd8d4a11b88917e7a8a1022beb6f",
      "tags": { "es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu" },
      "memory_mb": 384,
      "token_memory_kb": 400
    },
    {
      "name": "from_romance",
      "adapter": "opus-mt",
      "repository": "Helsinki-NLP/opus-mt-tc-bible-big-itc-deu_eng_fra_por_spa",
      "revision": "4bcdcc2580bef62cae46ec574655c22219f3aaf3",
      "tags": { "es": "spa", "pt": "por", "fr": "fra", "it": "ita", "en": "eng", "de": "deu" },
      "memory_mb": 384,
      "token_memory_kb": 400
    },
    {
      "name": "m2m100-418m",
      "adapter": "multilingual",
      "scheme": "m2m100",
      "repository": "jncraton/m2m100_418M-ct2-int8",
      "revision": "7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0",
      "tokenizer": { "repository": "facebook/m2m100_418M", "revision": "55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636" },
      "memory_mb": 640,
      "token_memory_kb": 800,
      "batch_tokens": 1024
    }
  ],
  "routes": [
    { "source": "es", "target": "en", "model": "from_romance", "score": 2 },
    { "source": "es", "target": "en", "model": "m2m100-418m", "score": 1 },
    { "source": "en", "target": "es", "model": "to_romance", "score": 2 },
    { "source": "es", "target": "nl", "model": "m2m100-418m", "score": 1 },
    { "source": "nl", "target": "es", "model": "m2m100-418m", "score": 1 }
  ]
}
```

Este archivo conserva los dos modelos OPUS-MT para el español y el inglés, y añade M2M100 418M para el neerlandés. Del español al inglés lo cubren dos modelos; lo atiende la ruta con mayor puntuación, `from_romance`. Las puntuaciones de este ejemplo son ilustrativas: use las puntuaciones que haya medido con sus propios textos.

Un archivo de rutas sustituye por completo el catálogo incorporado: enumere todos los pares que quiera, incluidos los de OPUS-MT. Las rutas de la elección incorporada están en `engine/translation_engine/library.py`.

### Campos de un modelo

| Campo | Adaptadores | Obligatorio | Significado |
|---|---|---|---|
| `name` | Todos | Sí | El nombre del modelo en el catálogo. Las rutas lo nombran, y las respuestas del servicio lo muestran en `routes` |
| `adapter` | Todos | Sí | Cómo lo ejecuta el motor: `opus-mt`, `multilingual` o `fake` |
| `repository` | `opus-mt`, `multilingual` | Sí | El repositorio del modelo en Hugging Face |
| `revision` | `opus-mt`, `multilingual` | Sí | La revisión exacta del repositorio, para que todas las construcciones usen los mismos pesos |
| `tags` | `opus-mt`, `multilingual` | No | Para `opus-mt`: cada idioma de destino y la etiqueta que el modelo espera delante del texto (`es` → `spa`); se omite en un modelo con un solo idioma de destino. Para `multilingual`: cada idioma y el código que usa el modelo, para los idiomas que el motor no conoce |
| `scheme` | `multilingual` | Sí | `nllb` o `m2m100`: cómo se indican los idiomas al modelo |
| `tokenizer` | `multilingual` | Sí | `repository` y `revision` del modelo original, del que se toma el tokenizador |
| `memory_mb` | Todos | No | Memoria del modelo una vez cargado, en MiB, que se usa para planificar las ranuras. 768 si se omite |
| `token_memory_kb` | Todos | No | Memoria que añade cada token de un lote en curso mientras se traduce, en KiB, que se usa para planificar los tokens por lote. 512 si se omite. Un archivo que aún indique `slot_memory_mb` se lee como esa memoria repartida entre `batch_tokens` |
| `batch_tokens` | Todos | No | Máximo de tokens por lote. 2048 si se omite; el motor da menos cuando su memoria no admite todas las ranuras con ese lote, y `ENGINE_BATCH_TOKENS` lo sustituye |

Los adaptadores:

| Adaptador | Para | Qué ocurre al construir la imagen |
|---|---|---|
| `opus-mt` | Cualquier modelo OPUS-MT de Hugging Face | El modelo se descarga en su revisión y se convierte a CTranslate2 con pesos int8, conservando la atención que se usa para la alineación |
| `multilingual` | Modelos NLLB-200 y M2M100 ya convertidos a CTranslate2 | Se descargan, en sus revisiones, los pesos convertidos y el tokenizador del modelo original |
| `fake` | Pruebas | Nada: el modelo responde sin pesos |

### Campos de una ruta

| Campo | Obligatorio | Significado |
|---|---|---|
| `source` | Sí | El idioma desde el que traduce, tal como lo escribe el servicio (`es`) |
| `target` | Sí | El idioma al que traduce |
| `model` | Sí | El `name` de uno de los modelos |
| `score` | No | Un número; cuando varias rutas cubren el mismo par, gana la más alta. Una puntuación ausente o `null` cuenta como 0 y, entre puntuaciones iguales, gana la primera ruta del archivo |

El motor comprueba el archivo al arrancar y al construir la imagen. Rechaza un adaptador desconocido, una ruta que nombra un modelo que no está en la lista y, en un modelo `multilingual`, un idioma para el que no tiene código; el mensaje indica el problema.

## Códigos de idioma

- Con `opus-mt`, a un modelo OPUS-MT multilingüe se le indica el idioma de destino con una etiqueta, como `>>spa<<`. `tags` debe contener todos los idiomas de destino de sus rutas. Los dos modelos OPUS-MT incorporados conocen también el alemán (`deu`): con las etiquetas anteriores, un archivo de rutas puede añadir rutas entre el alemán y las lenguas romances, como `de` a `es` con `to_romance` y `es` a `de` con `from_romance`.
- Con `nllb`, el motor conoce los códigos de 38 idiomas, enumerados en [Elegir un modelo](page:guides/choose-a-model). Para otro idioma, añádalo a `tags`, por ejemplo `"tags": { "sw": "swh_Latn" }`.
- Con `m2m100`, el código del servicio se usa tal cual, salvo que `tags` indique otro; debe ser uno de los 100 códigos de M2M100.

## Construir el motor con el archivo

El archivo se lee al construir la imagen, para incluir los modelos, y al arrancar el motor, para conocer sus rutas. Las dos cosas ocurren dentro de la imagen, así que el archivo va en la carpeta del código del motor.

1. Guarde el archivo como `engine/translation_engine/routes.json`.
2. Construya la imagen, desde la raíz del repositorio:

   ```bash
   docker build --target runtime -t translation-service-engine:custom \
     --build-arg ROUTES_FILE=translation_engine/routes.json engine
   ```

3. Indique al motor que lo use al arrancar, en `engine.env` con Docker Compose o en el config map `translation-service-engine-config` con Kubernetes:

   ```bash
   ROUTES_FILE=translation_engine/routes.json
   ```

4. Use la imagen nueva: `TRANSLATION_ENGINE_IMAGE=translation-service-engine:custom` con Docker Compose, o la sección `images` de su overlay con Kubernetes.

Con un archivo de rutas, `ENGINE_MODEL` y `ENGINE_LANGUAGES` se ignoran. `ENGINE_MODEL=fake` es la excepción: siempre ejecuta el modelo sin pesos.

## Comprobar

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/routes
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

`GET /v1/routes` enumera una ruta por par, la ganadora, con su modelo y su puntuación. En `GET /v1/operations/engine`, `model` es `null` con un archivo de rutas, y `models` enumera todos los modelos cargados.

El motor planifica sus ranuras y sus tokens por lote con la suma de `memory_mb` de todos los modelos y el mayor `token_memory_kb`. Indique cifras reales para sus modelos, medidas como explica [Eficiencia del motor](page:studies/engine-efficiency), o el motor podría planificar lotes que no caben en su memoria; véase [Bloques y capacidad](page:concepts/blocks-and-capacity).

> [!WARNING]
> Compruebe la licencia de cada modelo que añada. Los modelos NLLB-200 tienen licencia CC BY-NC 4.0 y no pueden usarse con fines comerciales.
