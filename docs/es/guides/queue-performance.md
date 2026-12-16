---
title: Rendimiento de la cola y la base de datos
summary: Lo que cuestan en la base de datos, en procesador y en memoria la cola, las reclamaciones y los procesos del plano de control con miles de bloques esperando, cómo se midió, qué se cambió por ello y qué ajustes se siguen para producción.
order: 115
---

El motor traduce; todo lo demás es una cola en PostgreSQL que leen y escriben cuatro procesos. Esta página recoge lo que cuesta esa cola cuando llega de golpe un lote de peticiones, cómo se midió, qué se cambió a raíz de las mediciones y qué fijar en producción.

## Cómo se midió

| Elemento | Valor |
|---|---|
| Base de datos | PostgreSQL 17 en un contenedor propio, limitado a 4 núcleos |
| Bus | RabbitMQ 4 en un contenedor sobre los mismos 4 núcleos |
| Motor | Un motor falso con la interfaz de `engine/v1`: 8 huecos, 15 ms por bloque, sin modelo |
| Procesos | Los cuatro procesos del plano de control, compilados desde el repositorio, con los valores de `.env.example` y `BLOCK_UNITS=4` |
| Volúmenes | 2 000, 20 000 y 100 000 filas en `process_queue` y otras tantas peticiones: un 5 % esperando su plan, un 40 % de las filas bloques esperando, 20 por idioma y 2 idiomas por petición, y el resto terminadas a lo largo de los periodos de retención |

Se tomaron dos clases de medida:

- **Cada sentencia por separado.** Cada sentencia que los procesos ejecutan a menudo (las reclamaciones, los recuentos, el barrido de concesiones, la escritura de un resultado, los borrados de retención, los listados de la API, la bandeja de salida y la de entrada del bus) se ejecutó con `EXPLAIN (ANALYZE, BUFFERS)` cinco veces en cada volumen; las tablas dan la mediana. «Antes» es el código de la versión 1.0.0 con los valores por defecto de PostgreSQL; «después» es esta versión, cuyas conexiones se abren con `jit=off`.
- **Los procesos ante un lote.** Una base de datos con las últimas migraciones, de 30 a 60 segundos en reposo, después 2 000 órdenes `translate_content` de 40 textos a 2 idiomas (40 000 bloques) enviadas a la vez al bus, hasta que todas terminaron y se publicó cada evento, y otros 30 segundos en reposo. Cada proceso anotó su procesador y su memoria cada segundo, y `pg_stat_statements` cada sentencia.

## Las sentencias

Milisegundos, mediana de cinco ejecuciones, con 2 000 / 20 000 / 100 000 filas. Entre dos series sobre los mismos datos las medianas se movieron hasta un tercio; las diferencias que importan son de diez veces y más.

| Sentencia | Antes | Después | Qué cambió |
|---|---|---|---|
| Reclamar un bloque | 2,9 / 17 / 125 | 1,7 / 3,8 / 7,3 | El reparto justo recorre las peticiones con bloques esperando y lee solo los primeros bloques de cada una |
| Reclamar dieciséis bloques | 2,0 / 19 / 116 | 2,1 / 3,9 / 7,0 | Lo mismo |
| Reclamar un plan | 0,6 / 0,7 / 3,6 | 0,6 / 1,5 / 1,8 | Igual |
| Reclamar todos los tipos del worker en una sola sentencia (`claimEach`) | Una sentencia por tipo | 1,9 / 5,8 / 21 | Las reclamaciones de cada tipo juntas, en una sentencia y un commit |
| Reclamar un tipo sin nada vencido | 0,4 / 0,3 / 0,4 | 0,4 / 0,4 / 0,2 | Igual; se pregunta mucho menos a menudo (abajo) |
| Órdenes que se lleva un trabajo de recepción | 0,2 / 0,2 / 0,3 | 0,3 / 0,3 / 0,1 | Igual |
| Recuento del trabajo en espera (línea de registro, una vez por minuto) | 0,4 / 1,3 / 5,6 | 0,4 / 1,2 / 3,7 | Igual |
| Recuperar concesiones caducadas | 0,2 / 0,1 / 0,2 | 0,2 / 0,2 / 0,1 | Igual |
| Resultado de un trabajo | 0,3 / 0,2 / 0,3 | 0,4 / 0,3 / 0,1 | La misma sentencia, sin un `BEGIN` y un `COMMIT` propios |
| Cola por tipo y estado | Todos los trabajos guardados | 0,5 / 2,9 / 7,5 | Solo los trabajos que esperan, corren o fallaron, y el recuento se reutiliza cinco segundos |
| Bandeja de salida: siguientes eventos que publicar | 0,4 / 1,2 / 5,6 | 0,5 / 1,3 / 3,3 | Igual |
| Bandeja de entrada: una orden recibida | 0,2 / 0,2 / 0,2 | 0,2 / 0,1 / 0,1 | Igual |
| Listado, primera página con su recuento | 0,2 / 1,1 / 5,1 | 0,3 / 1,1 / 3,4 | Igual |
| Listado por cursor | 0,2 / 0,3 / 0,3 | 0,4 / 0,4 / 0,2 | Igual |
| Listado de las fallidas | 0,3 / 0,4 / 1,3 | 0,3 / 0,6 / 0,7 | Igual |
| Retención, un lote de 5 000 trabajos terminados | 0,9 / 2,9 / 22 | 0,7 / 4,4 / 12 | Igual |
| Retención, un lote de 5 000 eventos publicados | 1,5 / 14 / 51 | 1,9 / 18 / 27 | Igual |

Tres hallazgos explican casi toda la tabla:

- **El reparto justo leía todos los bloques.** Para repartir los huecos entre peticiones, la reclamación antigua de un bloque leía cada bloque en curso o vencido, los numeraba por petición y los ordenaba, en cada reclamación: con 40 000 bloques esperando, 125 ms, y un worker que corre dieciséis bloques reclama varias veces por segundo. Ahora la reclamación recorre una a una las peticiones con bloques esperando a lo largo del índice parcial `process_queue_block_request_idx` (petición y después el orden de la reclamación, de los bloques pendientes o en reintento) y lee de cada una solo los bloques que aún caben en su tope y en el sitio libre: unas pocas lecturas de índice por petición. El reparto es el mismo.
- **JIT.** PostgreSQL compila una sentencia a código máquina cuando el planificador calcula que cuesta más que `jit_above_cost`. Las reclamaciones tienen subconsultas que el planificador valora como si se ejecutaran una vez por fila, así que cruzaban esa línea y se compilaban en cada llamada. Las sentencias de una cola son cortas y se ejecutan miles de veces; compilarlas nunca compensa.
- **Estadísticas tomadas antes de un lote.** Un lote de 2 000 peticiones es un pequeño porcentaje de una tabla que guarda un mes, por debajo del diez por ciento tras el que PostgreSQL vuelve a analizar una tabla por defecto, y el planificador elige entonces con cifras que ya no valen. La cola y las tablas que actualizan sus trabajos se analizan ahora cuando cambia un 2 % de sus filas.

Los borrados de retención leen tablas enteras y se dejaron como estaban: se ejecutan una vez por hora, tardan milisegundos, y un índice para ellos lo pagaría cada escritura de la bandeja de salida y de la cola.

## Los procesos ante un lote

PostgreSQL tuvo sus datos en memoria en estas dos ejecuciones, para que un commit cueste lo que cuesta en un disco rápido. En el volumen del equipo de pruebas un volcado a disco tardaba 10 ms, y las dos versiones quedaban entonces limitadas por sus commits: más de 1 500 segundos antes y 1 324 después para las 2 000 traducciones, mientras el tiempo que la base de datos pasaba ejecutando sentencias bajaba de 130,7 a 89,2 ms por segundo. «Antes» es la versión 1,0.0; «después» es esta versión. La memoria es la memoria residente de cada proceso, medida en Windows.

| Medida | Antes | Después |
|---|---|---|
| Tiempo hasta completar las 2 000 | 480 s | 215 s |
| Uso de los huecos del motor | 23 % | 49 % |
| Sentencias por traducción | 381 | 295 |
| Tiempo de ejecución en la base de datos por traducción | 115,4 ms | 80,8 ms |
| Procesador del contenedor de PostgreSQL, media | 90 % | 150 % |
| Errores de reconexión del publicador | 478 | 0 |
| Sentencias por segundo en reposo | 1,5 | 0,7 |

| Proceso | Procesador en reposo | Memoria en reposo | Procesador bajo el lote, media / p95 | Memoria bajo el lote | Montón de JavaScript bajo el lote |
|---|---|---|---|---|---|
| `api` | 0,6 % | 147 MiB | 2,0 / 8 % | 256 MiB | 89 MiB |
| `worker` | 0,4 % | 148 MiB | 70,3 / 103 % | 434 MiB | 261 MiB |
| `publisher` | 0,4 % | 140 MiB | 3,1 / 9 % | 242 MiB | 87 MiB |
| `subscriber` | 0,3 % | 150 MiB | 1,6 / 2 % | 310 MiB | 152 MiB |

## Qué cambió

| Cambio | Por qué |
|---|---|
| Cada conexión se abre con `jit=off` | Vea JIT arriba. No se fija con `pgbouncer=true`, porque PgBouncer rechaza las opciones de arranque, ni cuando la dirección trae sus propias `options` |
| El pool toma su tamaño y su espera de `DB_CONNECTION_LIMIT` y `DB_POOL_TIMEOUT`, o de `connection_limit` y `pool_timeout` de la dirección | `pg` ignoraba los dos: cada proceso abría diez conexiones, dijera lo que dijera `DB_CONNECTION_LIMIT`, y una consulta esperaba una sin fin |
| El reparto justo de los bloques recorre las peticiones a lo largo de un índice parcial nuevo | Vea arriba; el índice se construye con `CONCURRENTLY`, en su propia migración, para que nunca bloquee a los workers sobre una cola de tamaño de producción |
| Una pasada no vuelve a preguntar, durante `refillMs`, por un tipo de trabajo que se quedó corto | Preguntar por cada tipo después de cada trabajo terminado era una sentencia por tipo y por trabajo para nada. Cada ruta nombra los tipos que alimenta (`feeds`), por los que se vuelve a preguntar en cuanto termina uno de sus trabajos: una orden alimenta planes, un plan alimenta bloques y montajes, un bloque alimenta montajes |
| El resultado de un trabajo es una sola sentencia | Una transacción alrededor de una sola sentencia costaba un `BEGIN` y un `COMMIT` por trabajo |
| Un worker reclama todos los tipos de trabajo en una sola sentencia (`claimEach`) y escribe juntos, en otra, los resultados de los trabajos que terminaron (`saveMany`) | Una sentencia y un commit por tipo y por trabajo pasaron a ser uno por cada mirada a la cola; un trabajo fallido se sigue escribiendo solo, en la transacción que hace fallar aquello a lo que pertenece |
| La bandeja de salida se reclama en una sola sentencia y las publicaciones confirmadas se escriben juntas (`BatchedOutbox`); los eventos de métricas del bus se escriben por lotes (`BatchedMetricsSink`) | El conector leía ocho veces el lote, reclamaba cada fila con su propio `UPDATE`, completaba cada una con otro y escribía cada métrica con su propio `INSERT` |
| El publicador solo vuelve a conectar cuando su conexión está caída (`SteadyEventPublisher`) | La biblioteca cerraba y reabría la conexión por cada mensaje que el broker devolvía por no tener cola enlazada, que es cada evento que nadie escucha: cientos de reconexiones y errores de latido en un lote |
| Los recuentos de la cola de las rutas de operación dejan fuera los trabajos terminados y se reutilizan cinco segundos | Cada lectura de métricas leía todos los trabajos guardados |
| `process_queue`, `request`, `target`, `block`, `outbox_events` e `inbox_events` se analizan cuando cambia un 2 % de sus filas y se limpian cuando cambia un 5 % | Vea las estadísticas arriba; además, las filas muertas de las actualizaciones no se acumulan en el índice de reclamación |

## Ajustes para producción

| Ajuste | Valor | Por qué |
|---|---|---|
| Límite de memoria de `worker` | 1 GiB | Durante el lote el worker usó como mucho 434 MiB, 261 MiB de ellos de montón de JavaScript. Node 24 en un contenedor fija su límite de montón en la mitad del límite de memoria, más o menos (259 MiB con 512 MiB, 432 con 768 MiB, 560 con 1 GiB, 864 con 1,5 GiB): 1 GiB deja el doble del montón que usó |
| Límite de memoria de `api` y `publisher` | 512 MiB | Usaron como mucho 256 MiB, con menos de 100 MiB de montón |
| Límite de memoria de `subscriber` | 768 MiB | Usó como mucho 310 MiB, con 152 MiB de montón: las órdenes traen todo el contenido que traducir |
| Memoria pedida por cada proceso | 192 MiB, 256 MiB para `worker` | Cada proceso ocupaba unos 150 MiB en reposo; pedir menos de lo que un proceso ocupa en reposo deja al planificador colocar más de lo que cabe en el nodo |
| Procesador | Lo pedido como está, sin límite | En reposo, cada proceso usó menos de un 1 % de un núcleo; durante el lote el worker usó un 70 % de uno |
| `NODE_OPTIONS` | Sin fijar | El límite de montón por defecto ya sigue al límite de memoria del contenedor |
| `DB_CONNECTION_LIMIT` | 10, el valor por defecto | Diez conexiones por proceso bastaron para el lote; súbalo solo para un worker cuyo motor tenga muchos más huecos |
| PostgreSQL | `jit=off` lo pone el servicio; detrás de PgBouncer, `ALTER ROLE ... SET jit = off` | Vea JIT arriba |
| Disco de PostgreSQL | Mídalo con `pg_test_fsync` | Cada trabajo termina en unos pocos commits; con 10 ms por volcado la cola no podía ir más deprisa que las cifras de arriba, hiciera lo que hiciera el código |
| `WORKER_POLL_MIN_MS`, `WORKER_POLL_MAX_MS`, `PUBLISH_INTERVAL_MS` | Como están (500, 5000, 2000) | En reposo, los cuatro procesos juntos ejecutaron menos de una sentencia por segundo |

## Repetir la medición

Las cifras de arriba salen de scripts que se guardan fuera del repositorio, que llenan una base de datos con los volúmenes de arriba y repiten las sentencias del código con `EXPLAIN (ANALYZE, BUFFERS)`. Para medir un despliegue tal como está, lea `pg_stat_statements` durante un lote: las reclamaciones (`WITH "candidates" AS MATERIALIZED`) deben quedarse en milisegundos de una cifra, y `SHOW jit` en una conexión del servicio debe responder `off`.
