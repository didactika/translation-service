---
title: Visión
summary: El problema que resuelve el servicio, el producto en una frase, quién lo necesita y para qué, las cualidades a las que aspira y lo que deja fuera.
order: 10
---

# Visión

Este documento expone para qué sirve el servicio. Todo lo que contienen los demás documentos técnicos se deriva de él.

## El problema

Traducir un texto corto no tiene complicación. Traducir todo lo demás sí la tiene:

- los subtítulos pierden sus tiempos cuando se traducen como texto plano;
- los documentos pierden su marcado;
- un texto con un pasaje en otro idioma sale mal traducido;
- un trabajo largo se pierde cuando falla una máquina;
- cada aplicación acaba conectando su propio modelo y su propia cola.

## El producto

**Traducción de textos sueltos, segmentos con tiempos y documentos completos, por la mejor ruta que tiene la máquina para cada par de idiomas, conservando los tiempos de los segmentos y el formato de los documentos.**

| Parte interesada | Necesita | Cómo responde el servicio |
|---|---|---|
| Aplicaciones | Traducir cualquier cosa sin ocuparse de cómo | Una solicitud por API o por orden; textos cortos al momento; el resultado en el evento o por API |
| Flujos de subtítulos | Los mismos segmentos, con sus tiempos, en otros idiomas | Frases unidas antes de traducir y repartidas de nuevo según la alineación del modelo |
| Flujos de documentos | El mismo documento en otro idioma | Markdown y HTML descompuestos y recompuestos con su marcado |
| Contenido multilingüe | Cada parte desde su propio idioma | Fragmentos traducidos desde su propio idioma; lo que ya está en el idioma de destino se copia |
| Operadores | Usar la máquina por completo, sin quedarse nunca sin memoria | Bloques en paralelo; un motor que admite trabajo según su presupuesto de memoria e indica cuándo está lleno |
| Operadores que eligen modelos | Otros idiomas, otros modelos | Una elección de modelos incorporados por configuración, y un archivo de rutas que combina modelos y asigna cada par al mejor |
| Seguridad | Ninguna puerta abierta a los datos | Ámbitos, solo las solicitudes propias, un motor sin puerto público, el contenido olvidado al terminar |

## Cualidades

| Cualidad | Objetivo | Medición |
|---|---|---|
| Velocidad | El modelo es el único cuello de botella | El plano de control por sí solo procesa unas 1,275 traducciones de segmentos por segundo, medidas con un modelo sin pesos en una estación de trabajo con 32 núcleos y 24 GiB para Docker |
| Calidad | Tan buena como el mejor motor medido, en procesadores | OPUS-MT: COMET 87.4 frente a 87.7 del mejor motor del estudio, a 171 palabras por segundo, en 8 núcleos; véanse los [estudios](page:studies/overview) |
| Tiempos | Los segmentos conservan sus tiempos | Probado: cada segmento vuelve con su `start_ms` y su `end_ms` |
| Formato | Los documentos conservan su marcado | Probados los viajes de ida y vuelta de texto plano, Markdown y HTML |
| Independencia | Un idioma que falla no retiene a los demás | Probado: un idioma falla y los demás se completan |

## Fuera del alcance

- Saber de dónde procede el contenido o para qué sirve: el servicio devuelve una `reference` que no interpreta.
- Transcribir, subtitular o guardar archivos: de eso se encargan otros servicios, a partir de sus eventos.
- Conservar el contenido: se olvida en cuanto termina la solicitud, y los resultados, después de `RESULT_RETENTION_HOURS`.
- Traducir en dos pasos a través de un tercer idioma: cada ruta es un solo modelo.
