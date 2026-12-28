---
id: DES
status: draft
origin: code
sourceOfTruth: code
---

# Diseño

## Arquitectura

El servicio tiene dos mitades. El **plano de control**, en TypeScript con NestJS y Fastify, recibe las solicitudes, mantiene la cola de trabajo en PostgreSQL y publica los eventos. El **motor de traducción**, en Python, es la única parte que toca los modelos. Las dos se comunican por HTTP mediante una interfaz interna, `engine/v1`, protegida por un token compartido.

El plano de control es una sola imagen que se ejecuta como procesos separados. Cada uno carga solo los módulos que usa y valida solo las variables que lee:

| Proceso | Punto de entrada | Qué hace |
| --- | --- | --- |
| `api` | `src/main.api.ts` | Sirve la API HTTP: pide, sigue, lee y cancela traducciones; traduce textos cortos al momento; rutas, idiomas y rutas de operaciones. |
| `subscriber` | `src/main.subscriber.ts` | Consume las órdenes del bus y las anota para el worker como trabajos `ORDER_INTAKE`. |
| `worker` | `src/main.worker.ts` | Ejecuta los trabajos de la cola: órdenes, planificaciones, bloques, montajes y retención. |
| `publisher` | `src/main.publisher.ts` | Envía al bus los eventos guardados en la bandeja de salida. |
| `keys` | `src/main.keys.ts` | Crea claves, las imprime y termina. |

Tres rasgos dan forma al diseño. Primero, el trabajo de una solicitud **se divide en trabajos** guardados en la base de datos: una planificación, un trabajo por bloque de cada idioma y un montaje por idioma, así que un fallo repite un bloque, los bloques se ejecutan en paralelo en cada hueco libre y un idioma que falla no frena a los demás. Segundo, **los eventos se guardan en la transacción de su cambio** (la bandeja de salida) y se envían después, así que un evento nunca anuncia un cambio deshecho y un bus caído no pierde nada. Tercero, **el motor admite trabajo por huecos y por un presupuesto de memoria** y responde `429` cuando está lleno, así que el plano de control espera en lugar de que el motor se quede sin memoria.

El código se organiza por funcionalidad en `src/modules`, y cada `interface` y `type` vive en un fichero de declaraciones `src/types/<feature>/<name>.types.d.ts` (tests: `tests/support/types/`); los valores de ejecución, como los esquemas zod y las constantes, se quedan en su módulo y los tipos los referencian con `import type`.

| Módulo | Responsabilidad |
| --- | --- |
| `auth`, `audit` | Claves de servicio y tokens con permisos; quién hizo qué, y cada rechazo. |
| `requests` | Pedir, cancelar y leer traducciones; `RequestLedger` mueve una solicitud o un idioma entre estados; `ImmediateTranslationService` traduce textos cortos al momento; `RequestViews` escribe lo que muestra la API, `review` incluido; `OrderIntakeRunner` aplica las órdenes anotadas. |
| `orders` | El consumidor de las órdenes y `OrderIntake`, que las anota para el worker. |
| `content` | `ContentUnitsBuilder` convierte cualquier contenido en piezas en su idioma y de vuelta; `DocumentCodec` desmonta y vuelve a montar texto plano, Markdown y HTML, y encuentra sus marcas con escáneres escritos a mano que tardan un tiempo lineal sea cual sea el documento; `BlockPlanner` corta las piezas en bloques de un solo idioma de origen. |
| `assembly` | `ContentParts` calcula la huella de los resultados y los corta en partes; `TimedTextFormats` escribe WebVTT, SubRip y texto. |
| `engine` | `EngineClient`, el cliente de `engine/v1`; cada llamada queda registrada. |
| `translation` | Los ejecutores de los trabajos de una solicitud; `BlockRunner` solo guarda una respuesta del motor con una traducción por elemento y anota las posiciones que el motor señala como rotas; `AssemblyRunner` las convierte en el `review` del idioma; `EngineOutcomes` decide si una llamada fallida significa esperar, reintentar o fallar. |
| `events` | Bandeja de salida, publicador y firmas. |
| `queue`, `worker` | La cola de trabajos en PostgreSQL y el worker que pasa cada tipo a su ejecutor. |
| `operations` | Salud, cola y métricas. |
| `contracts` | Sirve los documentos OpenAPI y AsyncAPI del despliegue. |
| `extensions` | Módulos de API que añade un despliegue y nombra en `EXTENSION_MODULES`. El servicio no trae ninguno. |

El motor, en `engine/translation_engine`, tiene estas partes:

| Parte | Qué hace |
| --- | --- |
| `config` | Lee una vez las variables del motor y las comprueba. |
| `library`, `catalogue` | Los modelos incluidos (OPUS-MT, NLLB-200 600M y 1.3B, M2M100 418M y 1.2B, y un modelo sin pesos para pruebas) y, para cada par, la ruta con mejor puntuación, de la librería o de `ROUTES_FILE`. |
| `models` | Un adaptador por familia: `opus_mt` (CTranslate2 int8), `multilingual` (NLLB-200 y M2M100), `fake`; `weights` descarga los pesos en una revisión exacta. |
| `sentences`, `text` | Unen segmentos en frases, cortan los textos largos, reparten cada traducción entre sus segmentos y detectan traducciones rotas (`looks_broken`, `repeats_itself`), salvo una repetición que ya tiene el original. |
| `capacity`, `admission` | Planifican huecos, hilos y lote dentro de `ENGINE_MEMORY_SHARE`, y rechazan trabajo cuando está lleno. |
| `engine`, `server` | Traducen una llamada en un solo lote, volviendo a traducir lo que parece roto y dejando vacío, con su posición en `broken_items`, lo que sigue roto; hacen fallar la llamada solo cuando todos los textos están rotos; las rutas de `engine/v1` y los contadores de `/metrics`. |

## Clases de diseño

![Clases de diseño](./class-diagram.svg)

![Clases de diseño: órdenes](./class-diagram-orders.svg)

![Clases de diseño: operaciones y contratos](./class-diagram-operations.svg)

![Clases de diseño: traducción](./class-diagram-translation.svg)

![Clases de diseño: worker](./class-diagram-worker.svg)

![Clases de diseño: eventos](./class-diagram-events.svg)

![Clases de diseño: motor de traducción](./class-diagram-engine.svg)

## Componentes

![Componentes](./components/components.svg)

## Despliegue

![Despliegue](./deployment/deployment.svg)

Las mismas imágenes se ejecutan con Docker Compose (`etc/compose/docker-compose.yaml`) y con Kubernetes (`etc/kubernetes/base`). En Kubernetes cada proceso tiene su deployment, el motor guarda sus modelos en un volumen persistente, un job aplica las migraciones y una política de red deja el motor accesible solo desde el plano de control.

## Modelo de datos

![Modelo de datos](./data-model/data-model.svg)

![Modelo de datos: tablas de apoyo](./data-model/data-model-supporting.svg)

| Esquema | Tabla | Guarda | Hasta |
| --- | --- | --- | --- |
| `translation` | `request` | Cada solicitud: quién la pidió, cómo llegó, su `reference` y su prioridad, el idioma principal, el tipo y el contenido, los contadores, el estado, lo que espera (`waiting_for`), el historial y el fallo. | `RETENTION_REQUEST_DAYS` después de terminar; su contenido se borra en cuanto termina |
| `translation` | `target` | Cada idioma de destino: estado, rutas usadas, bloques totales y terminados, lo copiado o dejado, `review` (las piezas que quedaron rotas, escrito al montarlo) y el fallo. | Con su solicitud |
| `translation` | `block` | Cada bloque: su idioma de origen, las posiciones de sus piezas, los elementos que envía, su estado y, al terminar, sus traducciones, las posiciones que quedaron `broken` y su ruta. | Con su solicitud; sus elementos y traducciones se borran cuando termina su idioma |
| `translation` | `result` | El contenido en un idioma, con su huella, tamaño, rutas y tiempo de cálculo. | `RESULT_RETENTION_HOURS` después de terminar, o una cancelación |
| `operations` | `process_queue` | Los trabajos `ORDER_INTAKE`, `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY` y `RETENTION_CLEANUP` con su estado, intentos, disponibilidad y reserva. | `RETENTION_FINISHED_JOB_DAYS` o `RETENTION_FAILED_JOB_DAYS` |
| `operations` | `engine_call` | Cada llamada al motor: ruta, resultado y `durationMs`, nunca el contenido. | `RETENTION_ENGINE_CALL_DAYS` |
| `operations` | `audit_log` | Quién pidió o canceló qué, y cada rechazo. Nunca contenido ni credenciales. | `RETENTION_AUDIT_DAYS` |
| `resilientmq` | `inbox_events`, `outbox_events`, `metric_events` | Órdenes recibidas, eventos por publicar y métricas de la librería de mensajería. | `RETENTION_MESSAGE_DAYS`, `RETENTION_METRIC_DAYS` |

En `public` solo vive la tabla de migraciones aplicadas, `_prisma_migrations`. Los destinos, los bloques y los resultados apuntan a su solicitud con `ON DELETE CASCADE`. Las columnas `block.broken` y `target.review` (`jsonb`, `NOT NULL`, por defecto `[]`) las añadió la migración `20261217100000_review_of_broken_units`, que solo añade columnas. Cada cambio de estado es un `UPDATE` condicional que añade al historial en la misma sentencia. La huella de un resultado se calcula sobre su JSON canónico, porque PostgreSQL reordena las claves de un `jsonb`.

## Realizaciones de los casos de uso

| ID | Caso de uso | Secuencia |
| --- | --- | --- |
| UC-001 | [Traducir textos cortos al momento](./use-cases/translateNow/README.md) | [secuencia](./use-cases/translateNow/sequence.svg) |
| UC-002 | [Pedir una traducción](./use-cases/requestTranslation/README.md) | [secuencia](./use-cases/requestTranslation/sequence.svg), [el guardado](./use-cases/requestTranslation/sequence-store.svg) |
| UC-003 | [Pedir una traducción por el bus](./use-cases/orderTranslation/README.md) | [secuencia](./use-cases/orderTranslation/sequence.svg), [la aplicación](./use-cases/orderTranslation/sequence-apply.svg), [los eventos](./use-cases/orderTranslation/sequence-events.svg) |
| UC-004 | [Traducir el contenido](./use-cases/translateContent/README.md) | [secuencia](./use-cases/translateContent/sequence.svg), [los bloques](./use-cases/translateContent/sequence-blocks.svg), [el ensamblado](./use-cases/translateContent/sequence-assembly.svg) |
| UC-005 | [Seguir las traducciones](./use-cases/followTranslation/README.md) | [secuencia](./use-cases/followTranslation/sequence.svg) |
| UC-006 | [Leer un resultado traducido](./use-cases/readResult/README.md) | [secuencia](./use-cases/readResult/sequence.svg) |
| UC-007 | [Cancelar una traducción](./use-cases/cancelTranslation/README.md) | [secuencia](./use-cases/cancelTranslation/sequence.svg) |
| UC-008 | [Consultar las rutas y los idiomas](./use-cases/listRoutes/README.md) | [secuencia](./use-cases/listRoutes/sequence.svg) |
| UC-009 | [Operar el servicio](./use-cases/operateService/README.md) | [secuencia](./use-cases/operateService/sequence.svg), [en segundo plano](./use-cases/operateService/sequence-background.svg) |
| UC-010 | [Crear claves](./use-cases/createKeys/README.md) | [secuencia](./use-cases/createKeys/sequence.svg) |
| UC-011 | [Leer los contratos](./use-cases/readContracts/README.md) | [secuencia](./use-cases/readContracts/sequence.svg) |
