---
title: Alineación de segmentos
summary: Cuántas palabras traducidas acaban en un segmento de subtítulos distinto del suyo cuando una frase se reparte entre sus segmentos por longitud o por la atención del modelo, medido en dos conjuntos de subtítulos.
order: 40
---

Los segmentos de subtítulos se unen en frases antes de traducirlos, y después cada frase traducida debe repartirse de nuevo entre sus segmentos. Una palabra que acaba en el segmento equivocado aparece en pantalla antes o después de pronunciarse. Esta página presenta el estudio que midió con qué frecuencia ocurre eso con dos formas de repartir. [Segmentos y alineación](page:concepts/segments-and-alignment) explica cómo lo hace el motor.

## Qué se midió

| Condición | Valor |
|---|---|
| Formas de repartir | **Por longitud**: cada segmento recibe una parte de las palabras traducidas proporcional a su parte del texto original. **Por atención**: cada palabra traducida va al segmento cuyas palabras originales miraba el modelo mientras la escribía, usando la atención de una capa de su decodificador, la capa 4, registrada con el ajuste de cabezas 16 |
| Conjuntos | Los subtítulos de grabaciones reales de clases: 1,960 fragmentos en 828 grupos. Los subtítulos del conjunto FLEURS de habla leída: 1,092 fragmentos en 460 grupos |
| Medidas | **Palabras fuera de su segmento**: la proporción de palabras traducidas colocadas en un segmento distinto del suyo. **F1 de los cortes**: lo bien que coinciden los cortes entre segmentos con los correctos, combinando en una sola cifra los cortes que faltan y los erróneos; 100 % es perfecto |

La *atención* de un modelo de traducción es lo que mira en el original mientras escribe cada palabra. Usarla para emparejar cada palabra traducida con las palabras del original se llama *alineación*.

## El resultado

| Conjunto | Palabras fuera de su segmento, por longitud | Palabras fuera de su segmento, por atención | F1 de los cortes, por longitud | F1 de los cortes, por atención |
|---|---|---|---|---|
| Grabaciones reales | 3.88 % | 1.43 % | 82.21 % | 84.04 % |
| FLEURS | 2.63 % | 0.71 % | 82.05 % | 83.57 % |

Las cifras por atención son las de su mejor ajuste.

- En los subtítulos de grabaciones reales, la atención redujo las palabras colocadas fuera de su propio segmento del 3.88 % al 1.43 %, a menos de la mitad.
- En el habla leída de FLEURS, del 2.63 % al 0.71 %, a una cuarta parte aproximadamente.
- El F1 de los cortes subió 1.83 puntos en las grabaciones reales y 1.52 en FLEURS.

El resumen del propio estudio, «3.9 % → 1.4 %», corresponde al conjunto de grabaciones reales.

## Los ajustes de la atención

El estudio probó la atención con doce ajustes, que su archivo de resultados nombra con tres parámetros, `s`, `p` y `b`. Las fuentes del estudio no definen estos parámetros, así que aquí solo se dan sus valores. Muchos ajustes dan el mismo resultado: en las grabaciones reales, todos los ajustes con `b0.15` dan 1.43 % y todos los ajustes con `b0.0` dan 1.52 %; en FLEURS, 0.71 % y 0.75 %.

| Conjunto | Cómo se reparte la frase | Palabras fuera de su segmento (%) | F1 de los cortes (%) | Fragmentos | Grupos |
|---|---|---|---|---|---|
| Grabaciones reales | Solo por longitud | 3.88 | 82.21 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.0 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.0 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.15 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.15 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.3 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.0 p0.3 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.0 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.0 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.15 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.15 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.3 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Grabaciones reales | Por atención, ajuste s0.5 p0.3 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| FLEURS | Solo por longitud | 2.63 | 82.05 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.0 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.0 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.15 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.15 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.3 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.0 p0.3 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.0 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.0 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.15 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.15 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.3 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | Por atención, ajuste s0.5 p0.3 b0.15 | 0.71 | 83.57 | 1092 | 460 |

## Lo que hace el servicio

El motor reparte las frases por atención cuando el modelo devuelve su atención, como hacen los modelos OPUS-MT de la elección predeterminada: se convierten de forma que devuelven la atención de la capa 4 de su decodificador, promediada sobre sus cabezas. NLLB-200 y M2M100 no la devuelven, y el motor reparte sus frases por longitud. Este estudio no midió el motor; [Segmentos y alineación](page:concepts/segments-and-alignment) muestra una frase traducida de las dos formas dentro del motor.
