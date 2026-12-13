---
id: UC-003
name: orderTranslation
title: Pedir una traducción por el bus
actor: Ordering service
package: Messaging
status: draft
origin: code
sourceOfTruth: code
requirement: RF-007, RF-008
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
| Actor | Ordering service |
| Paquete | Messaging |
| Objetivo | Pedir una traducción con un mensaje y recibir cada idioma como un evento. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-007, RF-008 |
| Entidades del dominio | Request, Message, Result |

## Contexto

Otro servicio, por ejemplo uno que hace subtítulos, trabaja con el bus de mensajes. Envía `translate_content` y recibe un `translation_completed` por idioma, con todo el contenido de ese idioma, y un `translation_request_completed` final.

## Precondiciones

- El servicio ejecuta el `subscriber` y el `publisher`, con `EVENTS_ENABLED=true`.
- La orden lleva `uuid`, `fired_at` y `request.uuid`.
- Si el servicio comprueba firmas, la orden va firmada por una clave de confianza.

## Postcondiciones

- Éxito: La solicitud se guarda una vez y cada cambio se anuncia con un evento guardado junto a él.
- Fallo: Una orden ilegible se confirma y se registra, nunca se reintenta; el contenido que supera los límites hace fallar la solicitud con `translation_failed`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Publica `translate_content` con la solicitud, los idiomas y el contenido. | Anota la orden en la bandeja de entrada, para que una entrega repetida no haga nada. |
| 2 |  | Comprueba la firma, según diga `EVENT_SIGNATURE_CHECK`. |
| 3 |  | Guarda la solicitud como en [Pedir una traducción](../requestTranslation/README.md). |
| 4 |  | Sigue con [Traducir el contenido](../translateContent/README.md); cada cambio guarda su evento en la bandeja de salida en la misma transacción. |
| 5 | Recibe `translation_started`, un `translation_completed` o `translation_failed` por idioma y `translation_request_completed`. | El `publisher` envía los eventos guardados con su clave de enrutado, firmados si hay clave de firma. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La orden no sigue su esquema, su firma falta o es incorrecta, o ya se había visto. | La confirma y registra el motivo; no cambia nada. | Fin |
| A2 | 3 | El contenido supera sus límites. | Guarda la solicitud como fallida y publica `translation_failed`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo. |
| RN-011 | Cada `translation_completed` lleva todo el contenido de un idioma, en partes ordenadas cuando no cabe en `EVENT_MAX_BYTES`. |
| RN-012 | Un evento se publica si y solo si se guardó su cambio. |
| RN-017 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
