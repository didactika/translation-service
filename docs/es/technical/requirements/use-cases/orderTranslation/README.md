---
id: UC-003
name: orderTranslation
title: Pedir una traducción por el bus
actor: OrderingService
package: Messaging
status: draft
origin: code
sourceOfTruth: code
entryPoints: "{namespace}.translate_content, ORDER_INTAKE, main.subscriber, main.publisher"
requirement: RF-007, RF-008, RF-014
includes: translateContent
extends: 
---

# UC-003 Pedir una traducción por el bus

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/orderTranslation/README.md) | [Diseño](../../../design/use-cases/orderTranslation/README.md) | [Implementación](../../../implementation/use-cases/orderTranslation/README.md) | [Pruebas](../../../implementation/use-cases/orderTranslation/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Servicio que ordena |
| Actores secundarios | Operator, que recibe `notification_generated` cuando una orden no se puede aplicar. |
| Paquete | Mensajería |
| Objetivo | Pedir una traducción con un mensaje y recibir cada idioma como un evento. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | La orden `<EVENT_NAMESPACE>.translate_content` en `EVENT_EXCHANGE`, leída de `ORDER_QUEUE` |
| Requisito | RF-007, RF-008, RF-014 |
| Entidades del dominio | Solicitud, Contenido, Destino, Resultado, Mensaje, Trabajo |

## Contexto

Otro servicio, por ejemplo `example-requester`, trabaja con el bus de mensajes. Envía `translate_content` y recibe un `translation_completed` por idioma, con todo el contenido de ese idioma y las piezas pendientes de revisión, o un `translation_failed`, y un `translation_request_completed` final.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Servicio que ordena | Cada orden aplicada una vez, y cada resultado, idioma a idioma, como un evento; las piezas que hay que revisar, nombradas en el evento. |
| Operador | Una orden que no se puede leer se registra y nunca entra en bucle; una que no se puede aplicar lanza una alerta; un bus caído no pierde nada. |
| Otros servicios del bus | Los eventos nombran la solicitud solo por `uuid` y `reference`, firmados cuando hay una clave de firma. |

## Precondiciones

- El servicio ejecuta el `subscriber`, el `worker` y el `publisher`, con `EVENTS_ENABLED=true`.
- La orden lleva `uuid`, `fired_at` y `request.uuid`.
- Si el servicio comprueba firmas, la orden va firmada por una clave de confianza para su tipo.

## Postcondiciones

- Éxito: La solicitud se guarda una vez y cada cambio se anuncia con un evento guardado junto a él; cada idioma terminado llega al servicio que ordena en `translation_completed`, con `target.review`.
- Fallo: Una orden ilegible se confirma y se registra, nunca se reintenta; el contenido que supera los límites o que no se puede guardar hace fallar la solicitud con `translation_failed`; una orden que agota sus intentos hace fallar su solicitud con `retries_exhausted`.
- Garantía mínima: un evento se publica si y solo si se guardó su cambio; una orden entregada dos veces no hace nada dos veces.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Publica `translate_content` con `uuid`, `fired_at`, `request`, `source_language`, `target_languages` y `content`. | El `subscriber` la toma de `ORDER_QUEUE`; la bandeja de entrada anota su id de mensaje. |
| 2 |  | Comprueba la firma, según diga `EVENT_SIGNATURE_CHECK`. |
| 3 |  | Valida la orden con su esquema; los campos que no conoce se descartan. |
| 4 |  | Anota la orden como un trabajo `ORDER_INTAKE`, identificado por su `uuid`, junto con las órdenes que llegaron con ella, y la confirma en cuanto se ha guardado. |
| 5 |  | El `worker` reclama un lote de hasta 100 órdenes y las aplica en una sola transacción, primero las cancelaciones, cada orden en un punto de guardado propio. |
| 6 |  | Comprueba el contenido y sus límites, y guarda la solicitud, sus destinos y su planificación como en [Pedir una traducción](../requestTranslation/README.md). |
| 7 |  | El trabajo sigue en [Traducir el contenido](../translateContent/README.md); cada cambio guarda su evento en la bandeja de salida en la misma transacción. |
| 8 |  | El `publisher` envía los eventos guardados con su clave de enrutado, firmados cuando `EVENT_SIGNING_KEY_FILE` está configurada. |
| 9 | Recibe `translation_started`, un `translation_completed` (en partes ordenadas, con `target.review`) o `translation_failed` por idioma, y `translation_request_completed`. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El broker entrega otra vez la misma orden. | La bandeja de entrada conoce su id de mensaje; no se anota nada dos veces. | Fin |
| A2 | 6 | El `request.uuid` ya se conoce, sea cual sea el orden y el `fired_at` con que lleguen las órdenes. | Conserva la primera solicitud; no crea nada. | Fin |
| A3 | 9 | Un idioma ocupa más de `EVENT_MAX_BYTES`. | `translation_completed` viaja en partes ordenadas, cada una con la huella del conjunto. | Fin |
| A4 | 9 | Algunas piezas de un idioma quedaron rotas. | Cada parte las enumera en `target.review`; el idioma se da igualmente por hecho. | Fin |
| A5 | 7 | El servicio que ordena cancela la solicitud. | Se aplica [Cancelar una traducción](../cancelTranslation/README.md); se publica `translation_canceled`. | Fin |
| A6 | 8 | No hay ninguna cola enlazada a la clave de enrutado de un evento. | El publisher lo cuenta como publicado. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 2 | Con la comprobación de firmas activa, la orden no va firmada, está alterada o la firma una clave que no es de confianza para su tipo. | La confirma, registra el motivo y no cambia nada. | Fin |
| E2 | 3 | La orden no sigue su esquema. | La confirma, registra el motivo y no cambia nada. | Fin |
| E3 | 4 | La orden tiene NUL o media pareja sustituta. | Anota una copia limpia una sola vez; el worker hace fallar su solicitud de inmediato con `content_invalid` y `translation_failed`. | Fin |
| E4 | 4 | La orden no se puede anotar. | La librería la envía a `ORDER_RETRY_QUEUE` y, tras `ORDER_MAX_ATTEMPTS`, a `ORDER_DEAD_LETTER_QUEUE`. | Paso 1 o Fin |
| E5 | 6 | El contenido supera sus límites o no se puede descomponer. | Guarda la solicitud `failed` con `content_too_large` o `content_invalid` y publica `translation_failed`. | Fin |
| E6 | 5 | Falla la aplicación de una orden. | Deshace solo esa orden, que gasta un intento y vuelve más tarde; las demás del lote se conservan. | Paso 5 |
| E7 | E6 | Una orden agota `WORKER_MAX_ATTEMPTS`. | Su solicitud falla con `retries_exhausted` y `translation_failed`, y se lanza `notification_generated` (`translation_job_failed`). | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo. |
| RN-002 | Se rechaza el contenido que supera los límites. |
| RN-011 | Cada `translation_completed` lleva todo el contenido de un idioma, en partes ordenadas cuando no cabe en `EVENT_MAX_BYTES`. |
| RN-012 | Un evento se publica si y solo si se guardó su cambio. |
| RN-017 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena. |
| RN-023 | Las piezas que quedaron rotas pasan a `target.review`, en cada parte de `translation_completed`. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-003 | Una orden solo se confirma una vez anotada y aplicada en una transacción; un fallo la repite sin hacerla dos veces. |
| RNF-006 | Las firmas solo se comprueban y se ponen cuando se configura. |
| RNF-009 | Las órdenes y los eventos siguen `docs/api/asyncapi.yaml`. |
| RNF-010 | Unas pocas piezas rotas nunca le cuestan al idioma su evento. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Después del paso 6 | Incluye [Traducir el contenido](../translateContent/README.md) (UC-004). |
| Cualquier paso mientras se trabaja la solicitud | [Cancelar una traducción](../cancelTranslation/README.md) (UC-007) mediante `cancel_translation`. |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal, A1 | Una solicitud y una planificación por muchas veces que llegue la orden | `tests/integration/orders.spec.ts:107` |
| S2 | A2 | Se conserva la primera solicitud de un `request.uuid`, sea cual sea el orden de entrega | `tests/integration/order-permutations.spec.ts:70` |
| S3 | A3 | Un resultado demasiado grande para un evento, cortado en partes ordenadas | `tests/integration/translations.spec.ts:308` |
| S4 | A4 | Una respuesta cuyos elementos rotos nombra el motor, guardada y enumerada para revisión | `tests/integration/engine-answers.spec.ts:93` |
| S5 | E1 | Solo se acepta una orden firmada por una clave de confianza para su tipo | `tests/integration/order-signatures.spec.ts:81` |
| S6 | E2 | Una orden fuera de su esquema, confirmada e ignorada | `tests/integration/orders.spec.ts:157` |
| S7 | E3 | Un mensaje con NUL anotado una vez y confirmado; su solicitud falla de inmediato | `tests/integration/orders.spec.ts:171`, `tests/integration/orders.spec.ts:204` |
| S8 | E5 | Una orden por encima de los límites, fallida con un evento | `tests/integration/orders.spec.ts:144` |
| S9 | E6 | Cada orden de un lote en un punto de guardado propio | `tests/integration/orders.spec.ts:220` |
| S10 | E7 | Una orden que agota sus intentos hace fallar su solicitud y lanza una alerta | `tests/integration/orders.spec.ts:245` |
| S11 | Paso 8, A6 | Eventos enviados una vez, firmados; un evento que nadie escucha cuenta como publicado | `tests/integration/publisher.spec.ts:35`, `tests/integration/publisher.spec.ts:74` |
| S12 | Paso 9 | Cada evento tal como lo describe AsyncAPI | `tests/contract/asyncapi.spec.ts:118` |
| S13 | Paso 3 | Las mismas órdenes aceptadas y rechazadas que dice AsyncAPI, campo a campo | `tests/contract/asyncapi.spec.ts:72` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### La orden

![La orden](./specification.svg)

### El resultado

![El resultado](./specification-outcome.svg)
