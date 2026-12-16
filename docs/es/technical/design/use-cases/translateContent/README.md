---
id: UC-004
name: translateContent
title: Traducir el contenido
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Traducir el contenido — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateContent/README.md) | [Análisis](../../../analysis/use-cases/translateContent/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/translateContent/README.md) | [Pruebas](../../../implementation/use-cases/translateContent/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/translateContent/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `PlanRunner` | ejecutor | `src/modules/translation/plan.runner.ts` |
| `ContentUnitsBuilder`, `DocumentCodec`, `BlockPlanner` | dominio | `src/modules/content/` |
| `BlockRunner`, `EngineOutcomes` | ejecutor | `src/modules/translation/block.runner.ts`, `engine-outcomes.ts` |
| `AssemblyRunner`, `ContentParts` | ejecutor, eventos | `src/modules/translation/assembly.runner.ts`, `src/modules/assembly/content-parts.ts` |
| `RequestLedger.failTarget`, `closeIfDone` | registro | `src/modules/requests/request-ledger.ts` |
| `translation_engine` | motor | `engine/translation_engine/` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /engine/v1/routes` |  | cada par con su modelo y su puntuación, y los idiomas |  |
| `POST /engine/v1/translate` | `source`, `target`, `kind` (`texts` o `segments`), `items` | un texto por elemento, la ruta, el número de traducciones rotas y sus posiciones (`broken_items`) | `400`, `422 pair_unsupported`, `422 translation_broken`, `429` lleno |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | actualiza estado e historial; borra el contenido al final |
| `translation.target` | actualiza estado, rutas y contadores |
| `translation.block` | inserta, actualiza y borra al final |
| `translation.result` | inserta |
| `operations.process_queue` | inserta y actualiza trabajos |
| `operations.engine_call` | inserta una fila por llamada |
| `resilientmq.outbox_events` | inserta eventos |
