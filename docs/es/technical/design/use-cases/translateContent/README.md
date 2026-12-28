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
| `ServiceWorker`, `BlockFairShare.condition` | worker | `src/modules/worker/service.worker.ts`, `block-fair-share.ts` |
| `PlanRunner` | ejecutor | `src/modules/translation/plan.runner.ts` |
| `ContentUnitsBuilder`, `DocumentCodec`, `BlockPlanner` | dominio | `src/modules/content/` |
| `BlockRunner`, `problemOf`, `brokenOf` | ejecutor | `src/modules/translation/block.runner.ts` |
| `EngineOutcomes.judge` | dominio | `src/modules/translation/engine-outcomes.ts` |
| `AssemblyRunner` | ejecutor | `src/modules/translation/assembly.runner.ts` |
| `ContentParts` | eventos | `src/modules/assembly/content-parts.ts` |
| `RequestLedger.lock`, `move`, `waiting`, `fail`, `failTarget`, `endTargets`, `closeIfDone` | registro | `src/modules/requests/request-ledger.ts` |
| `EngineClient.routes`, `translate` | cliente | `src/modules/engine/engine.client.ts` |
| `TranslationEngine.translate`, `_translate_checked` | motor | `engine/translation_engine/engine.py` |
| `looks_broken`, `repeats_itself`, `split_long`, `distribute` | motor | `engine/translation_engine/text.py` |
| `sentences`, `catalogue`, `models`, `capacity`, `admission`, `server` | motor | `engine/translation_engine/` |

## Secuencia

### La planificación

![La planificación](./sequence.svg)

### Los bloques

![Los bloques](./sequence-blocks.svg)

### El ensamblado

![El ensamblado](./sequence-assembly.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /engine/v1/routes` |  | `routes` (`source`, `target`, `model`, `score`), `languages` | `401`; sin respuesta o `5xx` |
| `POST /engine/v1/translate` | `source`, `target`, `kind` (`segments` o `texts`), `items` | `items` (una traducción por elemento), `route` (`model`, `score`), `broken` y `broken_items` (posiciones que quedaron vacías, o como estaban cuando son una sola palabra corta) | `400 invalid_request`, `401`, `409 model_not_resident`, `422 pair_unsupported`, `422 translation_broken` (todos los textos rotos), `429 engine_full`, `5xx` |
| `<namespace>.translation_started`, `translation_completed` (con `target.review`), `translation_failed`, `translation_request_completed`, `notification_generated` | véase [UC-003](../orderTranslation/README.md) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `translation.request` | actualiza el estado, `waiting_for`, `started_at` y el historial; borra el contenido al cerrarse |
| `translation.target` | actualiza el estado, las rutas, los recuentos y los bloques hechos; `review` al montarse; el fallo |
| `translation.block` | inserta con `units` e `items`; actualiza a `TRANSLATING`, `PENDING`, `DONE` con `translations`, `broken` y `route`; `FAILED` o `CANCELED` cuando termina su idioma, y entonces borra los elementos y las traducciones |
| `translation.result` | inserta con el contenido, la huella, las rutas y `expires_at` |
| `operations.process_queue` | inserta y actualiza `TRANSLATION_PLAN`, `TRANSLATION_BLOCK`, `TRANSLATION_ASSEMBLY`; retira los de un idioma que ha terminado |
| `operations.engine_call` | una fila por llamada: `started`, y después `completed`, `retrying` o `failed` |
| `resilientmq.outbox_events` | inserta eventos |
