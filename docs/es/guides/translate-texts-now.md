---
title: Traducir textos cortos al momento
summary: Cómo traducir unos pocos textos cortos en una sola llamada con POST /v1/translate, cómo es la respuesta, sus límites y qué hacer cuando falla.
order: 20
---

`POST /v1/translate` funciona como un traductor en línea: los textos se traducen mientras la llamada espera, y no se guarda nada. Está pensado para unos pocos textos cortos, como las etiquetas de una aplicación, un título o una frase. Todo lo que sea mayor pasa por `POST /v1/translations`, que guarda la solicitud y su resultado: véanse [Traducir segmentos con tiempos](page:guides/translate-timed-segments) y [Traducir un documento](page:guides/translate-a-document).

## Qué necesita

- Una credencial con el ámbito `translations:write`.
- Los textos, todos en un mismo idioma, y el idioma al que traducirlos.

## Enviar los textos

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translate -d '{
  "source_language": "es",
  "target_language": "en",
  "texts": ["Guardar", "Cancelar"]
}'
```

| Campo | Significado |
|---|---|
| `source_language` | El idioma de todos los textos |
| `target_language` | El idioma al que traducir |
| `texts` | Los textos, al menos uno |

El cuerpo no acepta nada más: un campo que no está en esta tabla se rechaza con `400 invalid_request`.

## La respuesta

`200 OK`, con los textos traducidos en el mismo orden:

```json
{
  "source_language": "es",
  "target_language": "en",
  "texts": ["Save", "Cancel"],
  "route": { "model": "from_romance", "score": null }
}
```

`route` indica el modelo que ha traducido los textos y la puntuación de su ruta; véase [Rutas y modelos](page:concepts/routes-and-models). Cuando `source_language` y `target_language` son el mismo, los textos vuelven tal como estaban y la ruta es `{ "model": "copy", "score": null }`.

Cada texto se traduce por separado, sin el contexto de los demás. Un texto de más de 220 caracteres se corta en trozos al final de una frase, se traduce y se vuelve a unir. Una traducción que sale rota se traduce una vez más. Si sigue rota, ese texto vuelve vacío (o tal como estaba, si es una sola palabra corta), y la respuesta no lo indica: la respuesta inmediata no tiene `review`. Pida la traducción con `POST /v1/translations` cuando necesite saber qué fragmentos quedaron; véase [Segmentos y alineación](page:concepts/segments-and-alignment).

## Límites

| Límite | Variable | Valor predeterminado |
|---|---|---|
| Textos en una llamada | `IMMEDIATE_MAX_TEXTS` | 100 |
| Caracteres de todos los textos juntos | `IMMEDIATE_MAX_CHARACTERS` | 10,000 |

Por encima de cualquiera de los dos límites, la API responde `422 content_too_large`:

```json
{
  "type": "https://translation.example.org/problems/content-too-large",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "Translate at most 100 texts and 10000 characters at once; ask for larger content with POST /v1/translations.",
  "code": "content_too_large"
}
```

La llamada usa una ranura del motor, las mismas ranuras que usan los bloques de las traducciones guardadas. Mantenga estos límites pequeños, para que la API responda rápido y no retenga ranuras durante mucho tiempo.

## Cuando falla

| Respuesta | Causa | Qué hacer |
|---|---|---|
| `400 invalid_request` | El cuerpo no cumple el contrato: falta un campo, una lista está vacía, un código de idioma no es válido o sobra un campo | Corregir el cuerpo; `detail` indica el campo |
| `422 content_too_large` | Se superan los límites | Enviar menos textos o usar `POST /v1/translations` |
| `422 pair_unsupported` | Ninguna ruta traduce el idioma de origen al idioma de destino | Consultar los pares con `GET /v1/languages` |
| `422 translation_broken` | Todos los textos salieron rotos, incluso tras un segundo intento | Revisar los textos; probarlos uno a uno |
| `503 engine_busy` | Todas las ranuras del motor están ocupadas | Volver a intentarlo al cabo de unos segundos |
| `503 engine_unavailable` | El motor no responde | Volver a intentarlo más tarde; los operadores lo ven en las métricas de las llamadas al motor |
| `429 rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` llamadas en un minuto | Reducir el ritmo |

No se guarda nada, así que no hay nada que seguir ni cancelar: una llamada que falla puede repetirse tal cual.
