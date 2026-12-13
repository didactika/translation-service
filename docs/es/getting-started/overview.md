---
title: Visión general
summary: Qué es el servicio de traducción, qué recibe y qué devuelve, las piezas que lo forman y los términos que usa esta documentación.
order: 10
---

El servicio de traducción traduce contenido escrito de un idioma a uno o varios idiomas distintos. Recibe textos sueltos, segmentos con tiempos de un archivo de subtítulos o un documento completo, y devuelve el mismo contenido en cada idioma de destino: el mismo número de textos, los mismos segmentos con los mismos tiempos o el mismo documento con el mismo marcado.

Está construido para conservar la forma de lo que recibe, para traducir un contenido que mezcla varios idiomas, para usar la máquina entera sin quedarse sin memoria y para perder el menor trabajo posible cuando un proceso se detiene.

## Qué recibe y qué devuelve

| Usted entrega | Usted obtiene |
|---|---|
| El contenido: textos sueltos, segmentos con tiempos o un documento en texto plano, Markdown o HTML | El mismo contenido en cada idioma de destino, del mismo tipo |
| Su idioma principal y los idiomas a los que traducir (hasta 20 por defecto) | Una solicitud con un estado que puede seguir, y el estado de cada idioma de destino |
| De forma opcional: su propio identificador para la solicitud, un texto libre suyo y una prioridad | El resultado de cada idioma en JSON y, además, en WebVTT, SubRip o texto para los segmentos, o como el propio documento |
| De forma opcional: el idioma de cualquier fragmento que no esté en el idioma principal | Eventos en un bus de mensajes que informan de cada paso; el evento de cada idioma lleva todo su contenido traducido |

El servicio conserva el contenido solo mientras trabaja con él, y borra cada resultado al cabo de un tiempo fijado (siete días por defecto).

Hay tres formas de pedir una traducción:

- `POST /v1/translations` en la API HTTP, para cualquier contenido;
- una *orden*, un mensaje llamado `translate_content` publicado en un bus de mensajes RabbitMQ, con el mismo cuerpo;
- `POST /v1/translate`, para unos pocos textos cortos que se traducen mientras la llamada espera, como un traductor en línea. No se guarda nada.

## Qué ocurre con una solicitud

1. El servicio comprueba la solicitud frente a sus límites, la guarda y pone su plan en la cola.
2. El plan descompone el contenido en fragmentos de texto, cada uno en su propio idioma. Para cada idioma de destino decide qué fragmentos traducir, cuáles copiar porque ya están en ese idioma y cuáles dejar como están porque ningún modelo traduce su idioma. Corta los fragmentos que hay que traducir en *bloques* de un solo idioma de origen.
3. El motor de traducción traduce los bloques en paralelo, cada uno con el mejor modelo que tiene para su par de idiomas.
4. Cuando todos los bloques de un idioma han terminado, el servicio vuelve a reunir los fragmentos traducidos en un contenido del mismo tipo, lo guarda y lo publica.
5. Cuando todos los idiomas han terminado, la solicitud termina.

[Cómo funciona](page:concepts/how-it-works) sigue una solicitud paso a paso.

## Las piezas

El servicio consta de un *plano de control* (la parte que recibe las solicitudes, guarda su estado y reparte el trabajo) escrito en TypeScript con NestJS, y de un *motor de traducción* (la parte que ejecuta los modelos de traducción) escrito en Python. El plano de control es una sola imagen de contenedor que se ejecuta como cuatro procesos.

| Pieza | Qué hace |
|---|---|
| `api` | Responde a la API HTTP y traduce textos cortos al momento. No guarda estado propio, así que pueden ejecutarse varias copias en paralelo |
| `worker` | Toma trabajo de la cola: planes, bloques, ensamblajes de cada idioma y el borrado de los datos antiguos. Pueden ejecutarse varios a la vez |
| `subscriber` | Lee las órdenes del bus de mensajes. No hace falta cuando todo se pide a través de la API |
| `publisher` | Envía los eventos al bus de mensajes. No hace falta cuando los eventos están desactivados |
| Motor de traducción | Ejecuta los modelos de traducción en el procesador, por lotes, dentro de un presupuesto de memoria. No tiene puerto público y solo responde al plano de control |
| PostgreSQL | Guarda las solicitudes, los resultados, la cola de trabajo y los mensajes pendientes de envío |
| RabbitMQ | El bus de mensajes para las órdenes y los eventos. Opcional |
| Imagen de migración | Una segunda imagen del plano de control que aplica los cambios de la base de datos antes de que arranque una versión nueva |

## Glosario

| Término | Significado |
|---|---|
| Solicitud | Una traducción pedida, a uno o varios idiomas de destino. Se identifica con `request.uuid` |
| Referencia | Un texto libre suyo, de hasta 200 caracteres, que el servicio guarda y devuelve sin cambios en cada respuesta y en cada evento |
| Contenido | Lo que se traduce: `texts`, `segments` o un `document` |
| Fragmento | Un texto que hay que traducir: un texto suelto, el texto de un segmento o un tramo de texto de un documento. La API llama `units` al número de fragmentos |
| Idioma principal | El `source_language` de una solicitud: el idioma de todo fragmento que no indica el suyo |
| Idioma de destino | Un idioma al que traducir. Cada uno se sigue por separado y puede terminar de forma distinta |
| Copiado | Un fragmento que ya está en el idioma de destino y se devuelve tal como estaba |
| Sin traducir | Un fragmento en un idioma que ninguna ruta traduce al idioma de destino y que se devuelve tal como estaba |
| Modelo | Una red neuronal que traduce. Véase [Rutas y modelos](page:concepts/routes-and-models) |
| Pesos | Los archivos de un modelo, que se incluyen en la imagen del motor cuando se construye |
| Modelo de muchos a muchos | Un modelo que traduce entre dos cualesquiera de sus idiomas, como NLLB-200 o M2M100 |
| Ruta | El modelo que el motor usa para un par de idiomas, como español a inglés |
| Catálogo | La lista de modelos y rutas que ejecuta el motor |
| Puntuación | Un número asignado a una ruta; cuando dos rutas cubren el mismo par, gana la de mayor puntuación |
| CTranslate2 | Una biblioteca que ejecuta modelos de traducción con rapidez en procesadores |
| int8 | Pesos guardados como números enteros de 8 bits en lugar de números decimales de 32 bits; esta *cuantización* ocupa menos memoria y es más rápida |
| Segmento | Un fragmento con tiempos de un archivo de subtítulos: un inicio y un final, en milisegundos, y un texto |
| Alineación | La correspondencia entre cada palabra traducida y las palabras del original de las que procede, que se usa para repartir una frase traducida entre sus segmentos |
| Atención | Lo que un modelo mira en el original mientras escribe cada palabra; los modelos OPUS-MT la devuelven y el motor la usa para la alineación |
| Traducción rota | Una traducción que parece los bucles o los restos que escribe un modelo cuando falla; el motor la traduce de nuevo |
| Bloque | Un grupo de fragmentos de un mismo idioma de origen que se traduce en una sola llamada al motor |
| Plan | El primer trabajo de una solicitud: encuentra las rutas y corta los bloques |
| Ensamblaje | El último trabajo de cada idioma de destino: vuelve a reunir los fragmentos traducidos en un contenido |
| Ranura | El derecho a traducir un bloque en el motor en un momento dado; el motor tiene un número fijo de ranuras |
| Hilo | Un núcleo de procesador que trabaja para una ranura; cada ranura tiene su propio equipo de hilos |
| Lote | Varios fragmentos que se entregan a un modelo de una vez, lo que es más rápido que uno a uno. Su tamaño se cuenta en *tokens*, los trozos de palabras que lee un modelo |
| Trabajo | Una unidad de trabajo guardada en la cola, como «traducir el bloque 3 de este idioma» |
| Cola | La tabla de PostgreSQL donde esperan los trabajos; sobrevive a los reinicios |
| Reserva | La reserva que mantiene un worker sobre un trabajo mientras lo ejecuta; caduca si el worker muere |
| Orden | Un mensaje que pide al servicio que haga algo: `translate_content` o `cancel_translation` |
| Evento | Un mensaje que publica el servicio para informar de que algo ha ocurrido, como `translation_completed` |
| Bus de mensajes | El broker de mensajes RabbitMQ por el que viajan las órdenes y los eventos |
| Clave de enrutamiento | La etiqueta de un mensaje en el bus, que se usa para entregarlo a las colas que lo han pedido |
| Bandeja de salida | Una tabla donde los eventos se escriben en la misma transacción de base de datos que el cambio que comunican, y desde la que el `publisher` los envía |
| Bandeja de entrada | Una tabla que recuerda las órdenes ya recibidas, de modo que una entrega repetida no hace nada dos veces |
| Idempotencia | Pedir dos veces da el mismo resultado que pedir una; aquí, un `request.uuid` repetido no crea trabajo nuevo |
| Clave de servicio | Una credencial aleatoria que crea el operador y que se envía en la cabecera `Authorization` |
| JWT | Un token firmado que emite un proveedor de identidad y que se acepta como credencial cuando hay un emisor configurado |
| Ámbito | Un permiso asociado a una credencial, como `translations:write` |
| Huella | El hash SHA-256 de un contenido traducido, que se usa para comprobar que ha llegado completo |
| Retención | Cuánto tiempo se conserva un tipo de registro antes de que el servicio lo borre |
| chrF++, BLEU, COMET | Tres medidas de la calidad de una traducción que se usan en los [estudios](page:studies/overview): las dos primeras comparan caracteres y palabras con una traducción humana; la tercera usa un modelo entrenado con valoraciones humanas |

## Adónde ir después

- [Instalación](page:getting-started/installation) para ejecutar el servicio con Docker Compose o Kubernetes.
- [Primera solicitud](page:getting-started/first-request) para traducir desde cero.
- [Elegir un modelo](page:guides/choose-a-model) para decidir qué modelo se ajusta a sus idiomas y a su máquina.
- [Referencia de la API](page:reference/api) y [referencia de eventos](page:reference/events) para cada endpoint y cada mensaje.
