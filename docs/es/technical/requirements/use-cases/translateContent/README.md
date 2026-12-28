---
id: UC-004
name: translateContent
title: Traducir el contenido
actor: Requester, OrderingService
package: Translation
status: draft
origin: code
sourceOfTruth: code
entryPoints: TRANSLATION_PLAN, TRANSLATION_BLOCK, TRANSLATION_ASSEMBLY, main.worker
requirement: RF-003, RF-004, RF-014
includes: 
extends: 
---

# UC-004 Traducir el contenido

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/translateContent/README.md) | [Diseño](../../../design/use-cases/translateContent/README.md) | [Implementación](../../../implementation/use-cases/translateContent/README.md) | [Pruebas](../../../implementation/use-cases/translateContent/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante, Servicio que ordena |
| Actores secundarios | Operator, que recibe `notification_generated` cuando un trabajo falla para siempre. |
| Paquete | Traducción |
| Objetivo | Traducir el contenido de una solicitud guardada a cada idioma de destino, conservando tiempos y formato, y enumerar las piezas que no se pudieron traducir en lugar de perder el idioma. |
| Tipo | Secundario, esencial |
| Nivel | Subfunción |
| Disparador | El `worker` reclama el trabajo `TRANSLATION_PLAN` de una solicitud en `queued`. |
| Requisito | RF-003, RF-004, RF-014 |
| Entidades del dominio | Solicitud, Contenido, Pieza, Bloque, Destino, Resultado, Ruta, Trabajo |

## Contexto

Una vez guardada la solicitud, el trabajo lo hacen el `worker` y el motor de traducción. Cada idioma de destino avanza por su cuenta: un idioma que no se puede traducir falla solo y los demás siguen. A veces un modelo produce un bucle o restos sin sentido en una pieza; el motor vuelve a probar esa pieza, y una pieza que sigue rota se deja vacía y se enumera en el `review` de su idioma, para que unas pocas piezas así nunca cuesten el idioma entero.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante, Servicio que ordena | Cada idioma en cuanto termina, con los tiempos y las marcas conservados, cada pieza desde su propio idioma y las piezas que hay que revisar enumeradas; un idioma que falla dice por qué. |
| Persona que lee la traducción | Ningún bucle ni resto sin sentido de un modelo en el texto. |
| Operador | El motor nunca se queda sin memoria; un motor en espera no gasta intentos; cada solicitud recibe su parte de los huecos. |

## Precondiciones

- Una solicitud en `queued` con sus destinos en `pending` y su trabajo `TRANSLATION_PLAN`.
- El motor está listo, con los modelos de su catálogo cargados.

## Postcondiciones

- Éxito: Cada idioma queda `done`, con su resultado, su huella y su `review` (vacío cuando no quedó nada), o `failed` con su fallo; la solicitud queda `completed` si todos los idiomas están hechos, `partially_completed` si unos están hechos y otros han fallado, y `failed` si no está hecho ninguno; su contenido se borra y se publica `translation_request_completed`.
- Fallo: Una planificación que no puede ejecutarse hace fallar toda la solicitud, con todos sus idiomas, y publica `translation_failed`.
- Garantía mínima: unas pocas piezas rotas nunca hacen fallar un idioma; dos idiomas que terminan a la vez cierran su solicitud exactamente una vez.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 |  | El `worker` reclama la planificación, pasa la solicitud a `planning` y pide al motor sus rutas. |
| 2 |  | Convierte el contenido en piezas, cada una en su propio idioma (un documento guarda aparte sus marcas). |
| 3 |  | Para cada destino, aparta lo que ya está en el idioma de destino (se copia) y lo que está en un idioma sin ruta (se deja tal cual), y corta el resto en bloques de hasta `BLOCK_UNITS` piezas de un solo idioma de origen. |
| 4 |  | En una sola transacción pasa la solicitud a `translating` y cada destino a `translating`, escribe cada bloque con los elementos que envía y encola un trabajo `TRANSLATION_BLOCK` por bloque. |
| 5 |  | Reclama bloques en cualquier worker, repartiendo los huecos del motor entre las solicitudes que tienen bloques; el primer bloque de la solicitud fija `started_at` y publica `translation_started`. |
| 6 |  | Envía los elementos del bloque al motor por la ruta de su par; los segmentos se unen en frases y la traducción se reparte de vuelta entre ellos, conservando sus tiempos. |
| 7 |  | El motor revisa cada traducción; una que parece rota (un bucle, restos sin sentido, demasiado larga) se traduce otra vez prohibiendo la repetición; la respuesta vuelve con una traducción por elemento y ningún elemento roto. |
| 8 |  | Guarda las traducciones del bloque y su ruta; el último bloque del idioma lo pasa a `assembling` y encola `TRANSLATION_ASSEMBLY`, en la misma transacción. |
| 9 |  | Vuelve a poner las traducciones en un contenido del mismo tipo (segmentos con sus tiempos, un documento en su formato), marcando las piezas que quedaron en otro idioma, y calcula la huella y el `review` del idioma. |
| 10 |  | En una sola transacción marca el idioma como `done`, guarda el resultado hasta `RESULT_RETENTION_HOURS`, borra los textos de sus bloques y publica `translation_completed` en tantas partes como haga falta según `EVENT_MAX_BYTES`. |
| 11 |  | Cuando termina el último idioma, bloquea la solicitud, la cierra como `completed`, `partially_completed` o `failed`, borra su contenido y publica `translation_request_completed`. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 3 | Un destino no tiene ruta desde el idioma principal. | Hace fallar ese destino con `pair_unsupported` y publica `translation_failed` para él; los demás siguen. | Paso 4 |
| A2 | 3 | Un destino no tiene nada que traducir: todas las piezas se copian o se dejan tal cual. | Encola su montaje de inmediato. | Paso 9 |
| A3 | 7 | Unas pocas traducciones siguen rotas tras el segundo intento. | El motor deja cada una vacía (o como estaba, cuando es una sola palabra corta) y da su posición; el bloque guarda la respuesta y las posiciones en `broken`; el idioma sigue. | Paso 8 |
| A4 | 9 | Los bloques del idioma dejaron piezas rotas. | Sus posiciones en el contenido pasan a ser `review`, `[{index, reason: "broken"}]`, en orden; el idioma queda igualmente `done`. | Paso 10 |
| A5 | 1, 6 | El motor está lleno, o cargando el modelo de la ruta. | Espera sin gastar intento; la solicitud indica `waiting_for: engine_capacity`. | El mismo paso |
| A6 | 1, 6 | El motor no responde, o se queda colgado más de `ENGINE_TIMEOUT_MS`. | Espera sin gastar intento, preguntando cada 5 segundos durante `ENGINE_UNAVAILABLE_GRACE_MS` desde la primera llamada sin respuesta del trabajo, y después cada 30; la solicitud indica `waiting_for: engine_unavailable`. | El mismo paso |
| A7 | 6 | El motor ha fallado, o ha rechazado una llamada que dice que puede funcionar más tarde. | Vuelve a probar con una espera creciente, gastando un intento. | Paso 6 o E4 |
| A8 | 7 | La respuesta es corta, trae una traducción que no es texto, señala elementos rotos sin decir cuáles o tiene un blanco que el motor no ha señalado. | Vuelve a pedirla, gastando un intento, hasta `BLOCK_BROKEN_RETRIES` veces. | Paso 6 o E3 |
| A9 | 5 | Mientras tanto la solicitud se ha cancelado o su idioma ha terminado. | El trabajo no cambia nada y se salta con su motivo; una respuesta que llega tarde se descarta. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | El motor rechaza las rutas para siempre, o la planificación agota sus intentos. | Hace fallar toda la solicitud y todos sus idiomas, y publica `translation_failed`. | Fin |
| E2 | 7 | Todos los textos de la llamada están rotos. | El motor responde `422 translation_broken`; el idioma falla de inmediato con ese código. | Paso 11 |
| E3 | A8 | Las respuestas siguen sin poder usarse tras `BLOCK_BROKEN_RETRIES`. | Hace fallar el idioma con `translation_broken`. | Paso 11 |
| E4 | 6 | El motor rechaza la llamada para siempre, responde `model_not_resident` `ENGINE_NOT_RESIDENT_LIMIT` veces seguidas, o el bloque agota sus intentos o sus esperas. | Hace fallar el idioma con el código del motor, `model_not_resident`, el código que guardó el trabajo o `engine_unavailable`, y lanza `notification_generated` cuando ha fallado un trabajo. | Paso 11 |
| E5 | 10 | El resultado no cabe en eventos de `EVENT_MAX_BYTES`. | Hace fallar el idioma una sola vez con `content_too_large`. | Paso 11 |
| E6 | 9 | Un bloque tiene menos o más traducciones que piezas. | Hace fallar el idioma con `translation_broken`. | Paso 11 |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-003 | Cada pieza se traduce desde su propio idioma; lo que ya está en el idioma de destino se copia; una pieza en un idioma sin ruta se deja tal cual y se cuenta. |
| RN-004 | Un idioma de destino sin ruta desde el idioma principal falla solo con `pair_unsupported`. |
| RN-005 | Los segmentos conservan sus tiempos; los documentos conservan su formato. |
| RN-006 | Un motor lleno, cargando, ausente o colgado hace esperar a un trabajo sin gastar intento; un motor que falla se vuelve a probar, y cada fallo gasta un intento; un rechazo para siempre hace fallar el idioma de inmediato. |
| RN-007 | Una solicitud termina `completed`, `partially_completed` o `failed`, siempre con un fallo cuando no está hecho ninguno. |
| RN-013 | Un trabajo que agota sus intentos hace fallar su idioma, o su solicitud si es una planificación, y lanza `notification_generated`. |
| RN-015 | El contenido de una solicitud se borra cuando la solicitud termina. |
| RN-016 | Para cada par gana la ruta con mejor puntuación. |
| RN-018 | Dos idiomas que terminan a la vez cierran su solicitud exactamente una vez. |
| RN-020 | Los elementos rotos que nombra el motor se guardan y se anotan en el bloque; una respuesta que no se puede usar se vuelve a pedir y después hace fallar el idioma. |
| RN-022 | Todo cambio bloquea primero la solicitud. |
| RN-023 | Las posiciones rotas pasan a ser el `review` del idioma cuando se monta. |
| RN-024 | Una repetición que ya está en el original no es una rotura. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-001 | Los bloques se ejecutan en paralelo en todos los huecos; el plano de control nunca es el cuello de botella. |
| RNF-003 | Un fallo repite como mucho los bloques que estaban en curso; un idioma que falla no frena a los demás. |
| RNF-004 | El motor admite trabajo por huecos y responde `429` cuando está lleno. |
| RNF-007 | El contenido se borra cuando termina la solicitud; los textos de un bloque, cuando termina su idioma. |
| RNF-010 | Unas pocas piezas rotas se enumeran, y nunca son la causa de que falle un idioma. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Cualquier paso mientras se trabaja la solicitud | [Cancelar una traducción](../cancelTranslation/README.md) (UC-007). |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Segmentos traducidos a varios idiomas, bloque a bloque, conservando sus tiempos | `tests/integration/translations.spec.ts:55` |
| S2 | Pasos 2 y 3 | Cada segmento desde su propio idioma; piezas copiadas; un idioma sin ruta, apartado | `tests/integration/translations.spec.ts:104` |
| S3 | Paso 9 | Un documento Markdown conserva su formato | `tests/integration/translations.spec.ts:150`, `tests/unit/content.spec.ts:32` |
| S4 | Paso 6 | Segmentos traducidos como frases y repartidos de vuelta | `engine/tests/test_server.py:65` |
| S5 | Paso 7 | Un resultado roto, traducido otra vez sin repetición | `engine/tests/test_server.py:73` |
| S6 | A1 | Un destino sin ruta falla; los demás terminan | `tests/integration/translations.spec.ts:122` |
| S7 | A3 y A4 | Los elementos rotos que nombra el motor se guardan vacíos y se enumeran para revisión; no se enumera nada cuando todos los elementos se traducen | `tests/integration/engine-answers.spec.ts:93`, `tests/integration/engine-answers.spec.ts:110` |
| S8 | A3 | Un texto que sigue roto se deja vacío y se devuelve su posición; las frases rotas nombran todos los segmentos que abarcan | `engine/tests/test_server.py:100`, `engine/tests/test_server.py:109` |
| S9 | RN-024 | Una repetición que ya tiene el original no es una rotura; los bucles y los restos sin sentido sí | `engine/tests/test_text.py:66`, `engine/tests/test_text.py:12` |
| S10 | A5 y A7 | Espera mientras el motor está lleno; vuelve a probar cuando falla | `tests/integration/translations.spec.ts:198` |
| S11 | A5, E4 | Espera a un modelo que se está cargando; falla con `model_not_resident` cuando se repite demasiadas veces | `tests/integration/engine-answers.spec.ts:129` |
| S12 | A6 | Espera a un motor que se queda colgado; nunca gasta un intento en un motor que no responde | `tests/integration/engine-answers.spec.ts:144`, `tests/integration/engine-answers.spec.ts:179` |
| S13 | A8 y E3 | No se guardan respuestas cortas ni elementos rotos sin nombrar; se vuelven a pedir y después el destino falla | `tests/integration/engine-answers.spec.ts:78` |
| S14 | A9 | Se descarta la respuesta de un bloque cuya solicitud se ha cancelado | `tests/integration/api-edges.spec.ts:302` |
| S15 | E2 | Una llamada con todos sus textos rotos falla; un destino en el que no se puede traducir ninguno de sus textos falla sin frenar a los demás | `engine/tests/test_server.py:123`, `tests/integration/translations.spec.ts:217` |
| S16 | E4 | Un rechazo para siempre hace fallar el destino de inmediato, sea cual sea el código | `tests/integration/engine-answers.spec.ts:119` |
| S17 | E4 | Un bloque que agota sus intentos hace fallar su idioma y lanza la alerta; una espera que pasa del límite del worker lo hace fallar con `engine_unavailable` | `tests/integration/worker.spec.ts:67`, `tests/integration/worker.spec.ts:85` |
| S18 | E1 | Una planificación que agota sus intentos hace fallar toda la solicitud | `tests/integration/worker.spec.ts:98` |
| S19 | E5 | Un resultado que no cabe en eventos hace fallar su destino de inmediato | `tests/integration/request-lifecycle.spec.ts:105` |
| S20 | Paso 11 | Ningún idioma traducido: la solicitud falla | `tests/integration/translations.spec.ts:138` |
| S21 | Paso 5 | Los huecos se reparten entre las solicitudes | `tests/integration/fair-share.spec.ts:89` |
| S22 | RN-022 | La solicitud se bloquea antes que su destino | `tests/integration/request-lifecycle.spec.ts:81` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### La planificación

![La planificación](./specification.svg)

### Los bloques

![Los bloques](./specification-blocks.svg)

### El ensamblado

![El ensamblado](./specification-assembly.svg)
