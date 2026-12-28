---
id: UC-009
name: operateService
title: Operar el servicio
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.api, RETENTION_CLEANUP, GET /v1/operations/queue, GET /v1/operations/metrics, GET /v1/operations/engine, GET /health/live, GET /health/ready
requirement: RF-011, RF-012, RF-014
includes: 
extends: 
---

# UC-009 Operar el servicio

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/operateService/README.md) | [Diseño](../../../design/use-cases/operateService/README.md) | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Operador |
| Actores secundarios | El orquestador que sondea las rutas de salud; quien escuche `notification_generated`. |
| Paquete | Operaciones |
| Objetivo | Vigilar la cola, el motor y la salud, atender las alertas y mantener los datos dentro de su retención. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | El operador lee una ruta de operaciones; el `worker` se queda sin trabajo (retención cada `RETENTION_INTERVAL_MS`); un trabajo termina en `FAILED`; una orden de la bandeja de salida que nadie recoge se hace demasiado antigua. |
| Requisito | RF-011, RF-012, RF-014 |
| Entidades del dominio | Trabajo, Solicitud, Resultado, Mensaje |

## Contexto

Quien opera el servicio comprueba que está vivo y listo, cuánto trabajo espera y cuánto tarda, lo lleno que está el motor y con qué frecuencia salen rotas sus traducciones. El servicio borra los datos antiguos por sí mismo y lanza una alerta cuando un trabajo falla para siempre.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Operador | Cifras baratas de leer; una alerta por cada trabajo que falla para siempre; datos borrados a tiempo. |
| Solicitantes | Los resultados y el contenido no se guardan más tiempo del prometido. |
| Orquestador | Respuestas de salud que nunca esperan por el límite de frecuencia. |

## Precondiciones

- Para las rutas de operaciones, una credencial con `operations:read`. Las rutas de salud están abiertas.
- Para los contadores del motor, acceso a su red interna y su token.

## Postcondiciones

- Éxito: El operador tiene las cifras; los datos antiguos se borran; se avisa del trabajo fallido.
- Fallo: Una base de datos que no responde hace que `/health/ready` responda `503`; un motor que no responde hace que `/v1/operations/engine` responda `503`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Lee `/health/live` y `/health/ready`. | Responde que el proceso vive, y si la base de datos responde. |
| 2 | Lee `/v1/operations/queue`. | Cuenta los trabajos pendientes, en proceso, en reintento y fallidos, por tipo, reutilizando el recuento durante unos segundos. |
| 3 | Lee `/v1/operations/metrics`, como JSON o, con `Accept: text/plain`, como texto de Prometheus. | Responde los mensajes de la última hora, la cola y las llamadas al motor de la última hora por operación. |
| 4 | Lee `/v1/operations/engine`. | Responde los huecos, hilos, lote, presupuesto de memoria, modelos e idiomas del motor. |
| 5 | Lee `/metrics` del motor, con su token. | El motor responde sus contadores, entre ellos las traducciones hechas de nuevo porque parecían rotas (`translation_engine_retranslated_total`) y las que siguieron rotas (`translation_engine_broken_total`). |
| 6 |  | Cada `RETENTION_INTERVAL_MS` el worker sin trabajo encola un `RETENTION_CLEANUP` por destino, que borra en lotes lo que superó su retención. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 6 | Un trabajo termina en `FAILED`. | Hace fallar su idioma (bloque, montaje), su solicitud (planificación) o la solicitud de su orden, y publica `notification_generated` (`translation_job_failed`) en la misma transacción. | Fin |
| A2 | 6 | Una orden de la bandeja de salida que ninguna cola recoge sigue ahí pasado `OUTBOX_ORDER_MAX_AGE_MS`. | La aparta y publica `notification_generated` (`order_undeliverable`). | Fin |
| A3 | 5 | `translation_engine_broken_total` crece. | Las piezas que quedaron están en el `review` de cada idioma terminado (UC-005, UC-006); un idioma solo falla cuando está rota una llamada entera. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | La base de datos no responde. | `/health/ready` responde `503`. | Fin |
| E2 | 2, 3, 4 | No hay credencial válida, falta `operations:read` o se supera el límite de frecuencia. | Responde `401`, `403` o `429`. | Fin |
| E3 | 4 | El motor no responde. | Responde `503 engine_unavailable`. | Fin |
| E4 | 5 | Falta el token del motor. | El motor responde `401`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Un resultado existe hasta `RESULT_RETENTION_HOURS` después de terminar su idioma. |
| RN-013 | Un trabajo que agota sus intentos hace fallar su idioma o su solicitud y lanza `notification_generated`. |
| RN-020 | Los elementos rotos que nombra el motor se guardan y se enumeran, sin hacer fallar nada. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas de operaciones necesitan `operations:read`; la salud está abierta y nunca tiene límite de frecuencia. |
| RNF-007 | La retención borra a tiempo resultados, solicitudes y registros. |
| RNF-008 | Cada proceso valida sus variables al arrancar y enumera todos los problemas. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Paso 4 | La capacidad del motor | `tests/integration/translations.spec.ts:330` |
| S2 | Paso 6 | Todos los destinos barridos pasada su retención | `tests/integration/worker.spec.ts:31` |
| S3 | A1 | Un bloque que agota sus intentos hace fallar su idioma, cierra la solicitud y lanza la alerta | `tests/integration/worker.spec.ts:67` |
| S4 | A1 | Una planificación que agota sus intentos hace fallar toda la solicitud | `tests/integration/worker.spec.ts:98` |
| S5 | A1 | Un trabajo que sigue pidiendo que se reintente desiste al llegar al tope | `tests/integration/worker.spec.ts:111` |
| S6 | A2 | Una orden que ninguna cola recoge se abandona pasado `OUTBOX_ORDER_MAX_AGE_MS`, con una alerta | `tests/integration/publisher.spec.ts:95` |
| S7 | E2, salud | Identidades contadas por separado; la salud nunca se cuenta | `tests/integration/rate-limits.spec.ts:34` |
| S8 | Paso 3 | Un índice sobre la última vez que cambió cada llamada, para la retención y las métricas | `tests/integration/request-lifecycle.spec.ts:132` |
| S9 | Todos | Todas las rutas en el contrato, y ninguna más | `tests/contract/openapi.spec.ts:122` |
| S10 | Paso 5 | Los contadores de traducciones rotas | sin cubrir |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### Lo que consulta el operador

![Lo que consulta el operador](./specification-watch.svg)

### Lo que hace el servicio por su cuenta

![Lo que hace el servicio por su cuenta](./specification.svg)
