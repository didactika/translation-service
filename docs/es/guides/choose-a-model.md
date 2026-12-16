---
title: Elegir un modelo
summary: Cómo decidir con las cifras del estudio qué modelo incorporado se ajusta a sus idiomas, su máquina y su licencia, cómo construir con él la imagen del motor, qué idiomas conoce cada modelo de muchos a muchos y cómo comprobar lo que se ejecuta.
order: 80
---

El motor incluye cinco elecciones de modelo incorporadas, que se eligen con `ENGINE_MODEL` al construir su imagen. Esta guía le ayuda a elegir y después construye la imagen. [Rutas y modelos](page:concepts/routes-and-models) explica qué es cada modelo.

## Decidir

### Las cifras

El [estudio](page:studies/overview) midió todos los modelos incorporados en una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, con la traducción ejecutándose en un contenedor de 8 núcleos. La calidad se midió con las mismas 30 frases por dirección del conjunto de prueba FLoRes-200, que incluye traducciones humanas, en las 20 direcciones entre inglés, español, francés, italiano y portugués. La velocidad se midió sobre todas las frases que tradujo cada motor: 200 por dirección para OPUS-MT, NLLB-200 600M y M2M100 418M, y 30 para los dos modelos más grandes.

| `ENGINE_MODEL` | COMET | chrF++ | Palabras por segundo | Minutos para 7,200 palabras a 4 idiomas | Memoria máxima | Licencia |
|---|---|---|---|---|---|---|
| `opus-mt` | 87.4 | 57.9 | 171 | 2.8 | 2.6 GB | Apache-2.0 |
| `nllb-200-1.3b` | 87.2 | 57.6 | 14 | 33.1 | 2.8 GB | CC BY-NC 4.0: no apto para uso comercial |
| `m2m100-1.2b` | 86.5 | 55.9 | 14 | 34.5 | 2.5 GB | MIT |
| `nllb-200-600m` | 86.4 | 55.9 | 69 | 7.0 | 3.3 GB | CC BY-NC 4.0: no apto para uso comercial |
| `m2m100-418m` | 84.7 | 54.1 | 68 | 7.0 | 2.7 GB | MIT |

- *COMET* es una puntuación de 0 a 100 que asigna un modelo entrenado con valoraciones humanas de traducciones; *chrF++* compara los caracteres y las palabras de una traducción con la traducción humana, también de 0 a 100. En ambas, más alto es mejor.
- *Minutos para 7,200 palabras a 4 idiomas* es el tiempo necesario para traducir unas 28,800 palabras a la velocidad medida: un contenido de referencia de 7,200 palabras, traducido a cuatro idiomas.
- *Memoria máxima* es la memoria más alta que alcanzó el proceso de traducción durante la medición.

[Motores de traducción](page:studies/translation-engines) recoge todas las cifras, por dirección, y los motores que no están en el motor.

### La elección

| Su situación | Elija | Por qué |
|---|---|---|
| Sus idiomas están entre inglés, español, francés, italiano y portugués | `opus-mt`, el valor predeterminado | La mejor calidad de los modelos incorporados en esos idiomas, el más rápido con diferencia y el único que mantiene las palabras de cada segmento con tiempos en su propio segmento mediante la atención |
| Necesita otros idiomas, sin uso comercial | `nllb-200-600m` | Conoce 200 idiomas, fue uno de los dos modelos de muchos a muchos más rápidos de los medidos (69 palabras por segundo, frente a 68 de M2M100 418M) y obtiene 86.4 de COMET |
| Necesita otros idiomas, con uso comercial | `m2m100-418m` o `m2m100-1.2b` | Licencia MIT. El más grande traduce mejor (86.5 frente a 84.7 de COMET) y unas cinco veces más despacio |
| Necesita la mejor calidad de un modelo de muchos a muchos y la velocidad importa menos | `nllb-200-1.3b` | 87.2 de COMET, 14 palabras por segundo; no apto para uso comercial |
| Necesita los cinco idiomas con OPUS-MT y algunos otros | Un archivo de rutas que combine ambos | Véase [Añadir modelos y rutas propios](page:guides/add-your-own-models-and-routes) |

> [!IMPORTANT]
> El estudio midió los modelos solo entre inglés, español, francés, italiano y portugués. No aporta nada sobre la calidad de ningún modelo en otros idiomas. Pruebe sus propios textos antes de confiar en un modelo para un idioma distinto de esos cinco.

> [!WARNING]
> NLLB-200 tiene licencia CC BY-NC 4.0. No use `nllb-200-600m` ni `nllb-200-1.3b` con fines comerciales.

## Idiomas de los modelos de muchos a muchos

Con un modelo de muchos a muchos, `ENGINE_LANGUAGES` enumera los idiomas entre los que traducir, separados por comas, al menos dos. El motor construye una ruta para cada par ordenado: cinco idiomas dan 20 rutas. El valor predeterminado es `en,es,fr,it,pt`.

**NLLB-200** conoce 200 idiomas, pero escribe cada uno con su propio código, como `spa_Latn`. El motor conoce el código de estos 38:

```text
ar bg ca cs da de el en es et eu fi fr gl he hi hr hu id it ja ko lt lv nl no pl pt ro ru sk sl sv th tr uk vi zh
```

Para cualquier otro idioma de NLLB-200, indique su código en los `tags` del modelo en un archivo de rutas; véase [Añadir modelos y rutas propios](page:guides/add-your-own-models-and-routes).

**M2M100** conoce estos 100 códigos de idioma:

```text
af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv
ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn
tr uk ur uz vi wo xh yi yo zh zu
```

Un idioma que el modelo no conoce detiene la construcción de la imagen, y el arranque del motor, con un mensaje que lo nombra.

## Construir la imagen del motor

Los pesos del modelo elegido se incluyen en la imagen cuando se construye, y la imagen arranca con esa elección. La construcción necesita acceso a Hugging Face para descargar los pesos.

### Con Docker

Desde la raíz del repositorio:

```bash
docker build --target runtime -t translation-service-engine:nllb \
  --build-arg ENGINE_MODEL=nllb-200-600m --build-arg ENGINE_LANGUAGES=en,es,de,nl,pl engine
```

| Parte | Significado |
|---|---|
| `--target runtime` | Construye la imagen que se ejecuta, con los modelos dentro |
| `-t translation-service-engine:nllb` | El nombre y la etiqueta de la imagen nueva |
| `--build-arg ENGINE_MODEL=…` | El modelo: `opus-mt`, `nllb-200-600m`, `nllb-200-1.3b`, `m2m100-418m` o `m2m100-1.2b`. Vacío significa `opus-mt` |
| `--build-arg ENGINE_LANGUAGES=…` | Los idiomas de un modelo de muchos a muchos. `opus-mt` lo ignora, porque tiene sus propios pares fijos |
| `engine` | La carpeta del motor, el contexto de la construcción |

Después, use esa imagen para el motor: con Docker Compose, fije `TRANSLATION_ENGINE_IMAGE=translation-service-engine:nllb`; con Kubernetes, fije la imagen `translation-service-engine` en la sección `images` de su overlay.

### Con Docker Compose

El archivo de Compose pasa a la construcción los mismos dos valores como `TRANSLATION_ENGINE_MODEL` y `TRANSLATION_ENGINE_LANGUAGES`. Desde `etc/compose`:

```bash
export TRANSLATION_ENGINE_MODEL=m2m100-418m
export TRANSLATION_ENGINE_LANGUAGES=en,es,fr,it,pt,de
export TRANSLATION_ENGINE_IMAGE=translation-service-engine:m2m100
docker compose build engine
POSTGRES_PASSWORD=change-me docker compose up -d engine
```

Fijar `TRANSLATION_ENGINE_IMAGE` da a la imagen nueva su propio nombre, de modo que no sustituye la etiqueta de la imagen publicada. Conserve las mismas tres variables, por ejemplo en un archivo `.env` junto a `docker-compose.yaml`, para que las órdenes posteriores usen la misma imagen.

> [!NOTE]
> El modelo se decide al construir la imagen. Fijar `ENGINE_MODEL` en el entorno de un motor construido con otro modelo hace que busque pesos que no están en su imagen; con el sistema de archivos de solo lectura del archivo de Compose y de la base de Kubernetes, no puede obtenerlos. Para cambiar el modelo, vuelva a construir la imagen.

## Comprobar lo que se ejecuta

Una vez que el motor ha cargado sus modelos:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

```json
{
  "device": "cpu",
  "cores": 8,
  "slots": 2,
  "slots_free": 2,
  "threads_per_slot": 4,
  "batch_size": 1024,
  "memory_budget_bytes": 6871947673,
  "model": "m2m100-418m",
  "languages": ["de", "en", "es", "fr", "it", "pt"],
  "models": ["m2m100-418m"]
}
```

`model` es la elección; `languages`, todos los idiomas que alguna ruta lee o escribe; `models`, los modelos cargados. `GET /v1/routes` enumera todos los pares con su modelo, y `GET /v1/languages`, cada idioma con los idiomas a los que traduce. Traduzca algunos textos propios con `POST /v1/translate` antes de enviar trabajo real.

El registro del motor indica cuántos modelos y rutas ha cargado:

```text
[engine] 1 models loaded, 30 routes
```

## Memoria de cada modelo

El motor planifica sus ranuras y sus tokens por lote con las cifras de memoria de su biblioteca: lo que ocupa el proceso una vez cargado el modelo y lo que añade cada token de un lote en curso. Ambas se midieron dentro del motor con los pesos reales, en un contenedor de 8 núcleos y 3,5 GiB, traduciendo segmentos con tiempos inventados con 2 ranuras de 4 hilos y lotes de 512 y 1024 tokens; véase [Eficiencia del motor](page:studies/engine-efficiency). Las cifras planificadas dejan un margen sobre las medidas:

| `ENGINE_MODEL` | Planificado una vez cargado | Planificado por token de un lote en curso | Medido en el motor, cargado (memoria anónima) | Medido por token en curso |
|---|---|---|---|---|
| `opus-mt` (dos modelos) | 768 MiB | 400 KiB | 0.62 a 0.67 GiB | 0.26 a 0.39 MiB |
| `nllb-200-600m` | 896 MiB | 1024 KiB | 0.83 GiB | 0.97 a 0.99 MiB |
| `nllb-200-1.3b` | 1664 MiB | 1536 KiB | 1.55 GiB | 1.48 MiB |
| `m2m100-418m` | 640 MiB | 800 KiB | 0.59 GiB | 0.69 a 0.77 MiB |
| `m2m100-1.2b` | 1408 MiB | 1536 KiB | 1.28 GiB | 1.43 MiB |

Cada modelo se cargó desde su carpeta en 2 a 7 segundos. [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) convierte estas cifras en un tamaño de contenedor.
