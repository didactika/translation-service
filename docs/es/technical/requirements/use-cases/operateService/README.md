---
id: UC-009
name: operateService
title: Operar el servicio
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
requirement: RF-011, RF-012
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
| Actor | Operator |
| Paquete | Operations |
| Objetivo | Vigilar la cola, el motor y la salud, y mantener los datos dentro de su retención. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Requisito | RF-011, RF-012 |
| Entidades del dominio | Job, Call log, Request, Result |

## Contexto

Quien opera el servicio comprueba que está vivo y listo, cuánto trabajo espera y cuánto tarda, y lo lleno que está el motor. El servicio borra los datos antiguos por sí mismo y avisa cuando un trabajo falla definitivamente.

## Precondiciones

- Para las rutas de operaciones, una credencial con `operations:read`. Las rutas de salud están abiertas.

## Postcondiciones

- Éxito: El operador tiene las cifras; los datos antiguos se borran; los trabajos fallidos se avisan.
- Fallo: Una base de datos que no responde hace que `/health/ready` responda `503`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Lee `/health/live` y `/health/ready`. | Responde si el proceso vive y si la base de datos responde. |
| 2 | Lee `/v1/operations/queue` y `/v1/operations/metrics`. | Cuenta los trabajos por tipo y estado y las duraciones de la última hora, como JSON o texto de Prometheus. |
| 3 | Lee `/v1/operations/engine`. | Responde los huecos, hilos, lote, presupuesto de memoria, modelo e idiomas del motor. |
| 4 |  | Cada `RETENTION_INTERVAL_MS` borra lo que superó su retención, destino a destino, en lotes de 5.000. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La base de datos no responde. | Responde `503`. | Fin |
| A2 | 4 | Un trabajo termina en `FAILED`. | Hace fallar su idioma (bloque, montaje) o su solicitud (planificación) y publica `notification_generated`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Un resultado existe hasta `RESULT_RETENTION_HOURS` después de terminar su idioma. |
| RN-013 | Un trabajo que agota sus intentos hace fallar su idioma o su solicitud y lanza `notification_generated`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
