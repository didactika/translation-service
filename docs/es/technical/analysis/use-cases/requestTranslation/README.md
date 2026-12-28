---
id: UC-002
name: requestTranslation
title: Pedir una traducción
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una traducción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranslation/README.md) | **Análisis** | [Diseño](../../../design/use-cases/requestTranslation/README.md) | [Implementación](../../../implementation/use-cases/requestTranslation/README.md) | [Pruebas](../../../implementation/use-cases/requestTranslation/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/requestTranslation/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Solicitante | actor | Pide con un contenido y sus idiomas. |
| API de traducciones | boundary | Comprueba la credencial, el permiso y el cuerpo; responde con la solicitud y sus destinos. |
| RequestController | control | Comprueba el contenido y sus límites, aplica la idempotencia y guarda la solicitud con sus destinos y su planificación. |
| Unidades de contenido | control | Descompone el contenido en piezas, para comprobarlo y contarlas. |
| Request, Target, Job | entity | La solicitud guardada, un destino por idioma y el trabajo que la planifica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 6 |
| A1, A2: `request.uuid` repetido | 4 lo encuentra; `200` |
| E1, E2: credencial, consulta, cuerpo | 1 o 2 rechazados |
| E3, E4: contenido no admisible | 3 rechaza; `422` |
| E5: otro solicitante | 4 lo encuentra; `409` |

## Notas

El contenido se comprueba y se cuenta antes de guardar nada, así que un contenido que supera los límites no cuesta ningún trabajo.
