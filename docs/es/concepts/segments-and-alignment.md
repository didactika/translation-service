---
title: Segmentos y alineación
summary: Por qué los segmentos con tiempos se unen en frases antes de traducirlos, cómo se reparte cada frase traducida entre sus segmentos y cómo trata el motor las traducciones que salen rotas.
order: 40
---

Un segmento con tiempos es a menudo media frase. Traducido por separado pierde su sentido, y las palabras de un idioma no llegan en el mismo orden que las de otro. Por eso el motor traduce frases completas y después da a cada segmento su parte de la traducción. Esta página explica los dos pasos y lo que ocurre cuando un modelo escribe algo inutilizable.

## Unir los segmentos en frases

Antes de traducir los segmentos de un bloque, el motor une los segmentos consecutivos en frases. Empieza una frase nueva:

- después de una pausa de más de 800 milisegundos entre el final de un segmento y el inicio del siguiente;
- después de un segmento que termina una frase, con `.`, `?`, `!`, `¿`, `¡`, `…` o sus formas de ancho completo;
- cuando la frase superaría los 220 caracteres.

Una frase de menos de 15 caracteres se une a la siguiente, o a la anterior cuando es la última.

Antes de unirlos, el texto de cada segmento se limpia del ruido que suele traer el texto escrito por una máquina: se eliminan unos pocos caracteres sueltos de otra escritura en un texto latino, las secuencias de tres o más signos de puntuación iguales se reducen a dos y los espacios repetidos se reducen a uno.

El plano de control ayuda cortando los bloques de segmentos donde termina una frase. Un bloque contiene como máximo `BLOCK_UNITS` segmentos consecutivos de un mismo idioma; cuando un segmento del último quinto del bloque termina una frase, el bloque se corta después de él, de modo que el motor recibe frases completas. Los segmentos en otro idioma empiezan un bloque propio.

## Repartir una frase entre sus segmentos

Una vez traducida una frase, cada uno de sus segmentos debe recibir las palabras de la traducción que proceden de sus propias palabras, en orden y sin perder ninguna. El motor lo hace de una de dos formas.

### Por atención, con OPUS-MT

Mientras un modelo escribe cada palabra de una traducción, *mira* las palabras del original; cuánto mira cada una es su *atención*. Los modelos OPUS-MT del motor se convierten de forma que devuelven la atención de una capa de su decodificador, la capa 4, promediada sobre sus cabezas.

El motor suma esa atención palabra por palabra y asigna cada palabra traducida, en la medida en que lo permite el orden de las palabras, al segmento cuyas palabras originales miraba el modelo mientras la escribía. Elige los puntos de corte que mantienen la mayor atención dentro de cada segmento, con una ligera preferencia por cortar después de un signo de puntuación que cierra una oración (`.`, `?`, `!`, `…`, `,`, `;`, `:`). Esta correspondencia entre las palabras y las palabras del original se llama *alineación*.

Cuando las palabras de la atención no pueden emparejarse con las palabras del texto, el motor recurre al reparto por longitud.

### Por longitud, con los demás modelos

NLLB-200 y M2M100 no devuelven su atención. En ese caso, el motor da a cada segmento una parte de las palabras traducidas proporcional a los caracteres de su texto original, y desplaza cada corte a un signo de puntuación cercano cuando hay uno lo bastante próximo: a 12 caracteres o menos, o a menos del 35 % de la parte del segmento si eso es más.

### Cómo se ve la diferencia

Una comprobación dentro del motor, con los pesos reales de los modelos, tradujo al inglés estos tres segmentos con tiempos en español:

| Segmento | Original |
|---|---|
| 1 | La fotosíntesis es el proceso por el que |
| 2 | las plantas convierten la luz del sol en energía química. |
| 3 | En esta lección veremos cómo se calcula el área de un triángulo. |

Los dos primeros segmentos forman una frase; el tercero es una frase por sí solo.

| Segmento | OPUS-MT, repartido por atención | NLLB-200 600M, repartido por longitud |
|---|---|---|
| 1 | Photosynthesis is the process by which | Photosynthesis is the process by |
| 2 | plants convert sunlight into chemical energy. | which plants convert sunlight into chemical energy. |
| 3 | In this lesson we will see how to calculate the area of a triangle. | In this lesson, we'll see how to calculate the area of a triangle. |

Las dos traducciones de la frase son correctas. Con atención, «by which» se queda en el primer segmento, junto a «por el que», que es lo que traduce. Por longitud, «which» pasa al segundo segmento, a un intervalo de tiempo posterior a las palabras a las que acompaña. Para eso sirve la alineación: cada segmento contiene las palabras que corresponden a su propio intervalo de tiempo.

El [estudio sobre la alineación de segmentos](page:studies/segment-alignment) midió la diferencia en muchas frases. En un conjunto de segmentos con tiempos reales, la proporción de palabras que acabaron en un segmento distinto del suyo bajó del 3.88 % por longitud al 1.43 % con atención.

## Textos largos

Un texto o una frase de más de 220 caracteres se corta en trozos de longitud parecida, al final de una frase cuando es posible, si no después de una coma y, si no, en un espacio. Los trozos se traducen en el mismo lote y se vuelven a unir; también se une su atención, para que la alineación siga funcionando.

## Traducciones rotas

Un modelo de traducción falla a veces de una forma reconocible: repite una palabra o una expresión en bucle, o escribe algo mucho más largo que el original. El motor comprueba cada traducción y la considera *rota* cuando:

- está vacía;
- es más de ocho veces más larga que el original, más 32 caracteres;
- un carácter se repite ocho veces o más seguidas, o una palabra cinco veces o más seguidas;
- tiene al menos 12 palabras, de las que como mucho una cuarta parte son distintas, y la misma secuencia de tres palabras aparece cuatro veces o más;
- una palabra larga está formada por las mismas pocas letras repetidas.

Una repetición que ya tiene el original es de quien habla, no del modelo: cuando el original repite una palabra o una sílaba (`bla bla bla bla bla`), a su traducción solo se le aplican las dos primeras reglas.

Una traducción rota se traduce una vez más, esta vez prohibiendo al modelo que repita cualquier secuencia de tres tokens. Si sigue rota:

- un texto muy corto, de como máximo 6 caracteres y sin espacios, conserva su texto original;
- un texto más largo se deja vacío;
- su posición vuelve al servicio, que enumera el fragmento en el `review` del idioma de destino: `[{"index": 2, "reason": "broken"}]`, donde `index` es la posición del elemento (texto o segmento) en el contenido. El idioma termina igualmente `done`;
- cuando todas las traducciones de una llamada salen rotas, el motor rechaza la llamada con `translation_broken`, y el idioma de destino de ese bloque falla con ese motivo.

El motor cuenta en sus métricas las traducciones que tuvo que repetir y las que siguieron rotas; véase [Operación](page:guides/operations).

## Lo que no cambia

- El número de segmentos, su orden y sus tiempos no cambian nunca.
- Un segmento que no tenía texto sigue sin texto.
- Un segmento en un idioma sin ruta al idioma de destino se deja como estaba, y la forma WebVTT del resultado lo marca con un `<lang>`.

[Traducir segmentos con tiempos](page:guides/translate-timed-segments) muestra una solicitud completa.
