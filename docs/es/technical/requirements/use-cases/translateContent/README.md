---
id: UC-004
name: translateContent
title: Traducir el contenido
actor: Requester, Ordering service
package: Translation
status: draft
origin: code
sourceOfTruth: code
requirement: RF-003, RF-004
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
| Actor | Requester, Ordering service |
| Paquete | Translation |
| Objetivo | Traducir el contenido de una solicitud guardada a cada idioma de destino, conservando tiempos y formato. |
| Tipo | Secundario, esencial |
| Nivel | Subfunción |
| Requisito | RF-003, RF-004 |
| Entidades del dominio | Request, Content, Unit, Block, Target, Result, Route, Job |

## Contexto

Una vez guardada la solicitud, el trabajo lo hacen el `worker` y el motor de traducción. Cada idioma de destino avanza por su cuenta: un idioma que no se puede traducir falla solo y los demás siguen.

## Precondiciones

- Una solicitud en `queued` con sus destinos en `pending` y su trabajo `TRANSLATION_PLAN`.
- El motor está listo, con los modelos de su catálogo cargados.

## Postcondiciones

- Éxito: Cada idioma queda `done` o `failed`; la solicitud queda `completed` si al menos uno terminó y `failed` si no; su contenido se borra y se publica `translation_request_completed`.
- Fallo: Una planificación que agota sus intentos hace fallar toda la solicitud.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 |  | Toma la planificación, pide al motor sus rutas y convierte el contenido en piezas, cada una en su idioma. |
| 2 |  | Para cada destino, aparta lo que ya está en el idioma de destino (se copia) y lo que no tiene ruta (se deja tal cual), y corta el resto en bloques de un solo idioma de origen; encola un trabajo por bloque. |
| 3 |  | Traduce cada bloque en cualquier worker; los segmentos se unen en frases y la traducción se reparte de vuelta entre ellos, conservando sus tiempos. |
| 4 |  | El primer bloque publica `translation_started`; el último de un idioma encola su montaje. |
| 5 |  | Reconstruye el contenido del idioma (un documento conserva sus marcas), guarda el resultado con su huella y publica `translation_completed`. |
| 6 |  | Cuando termina el último idioma, bloquea la solicitud, la cierra y publica `translation_request_completed`. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 2 | Un destino no tiene ruta desde el idioma principal. | Hace fallar ese destino con `pair_unsupported`; los demás siguen. | Paso 3 |
| A2 | 3 | El motor está lleno o falla. | Espera sin gastar intento, o reintenta gastando uno. | Paso 3 |
| A3 | 3 | El texto de un bloque no se puede traducir o se agotan sus intentos. | Hace fallar ese idioma con `translation_broken` o `engine_unavailable`. | Paso 6 |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-003 | Cada pieza se traduce desde su propio idioma; lo que ya está en el idioma de destino se copia; una pieza en un idioma sin ruta se deja tal cual y se cuenta. |
| RN-004 | Un idioma de destino sin ruta desde el idioma principal falla solo con `pair_unsupported`. |
| RN-005 | Los segmentos conservan sus tiempos; los documentos conservan su formato. |
| RN-006 | Un motor lleno hace esperar a un bloque sin gastar intento; un motor que falla se vuelve a probar, y cada fallo gasta un intento. |
| RN-007 | Una solicitud termina `completed` si al menos un idioma terminó, y `failed` si fallaron todos. |
| RN-015 | El contenido de una solicitud se borra cuando la solicitud termina. |
| RN-016 | Los modelos salen de la configuración (`ENGINE_MODEL`, `ENGINE_LANGUAGES`, `ROUTES_FILE`); para cada par gana la ruta con mejor puntuación. |
| RN-018 | Dos idiomas que terminan a la vez cierran su solicitud exactamente una vez. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
