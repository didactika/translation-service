---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Mapa del código

| Elemento del modelo | Tipo | Ubicación en el código | Verificado |
| --- | --- | --- | --- |
| Solicitud, Destino, Bloque, Resultado | tablas | `src/database/prisma/schemas/translation.prisma` (`target.review` y `block.broken` incluidos) | sí |
| Piezas pendientes de revisión | tipo | `src/types/translation/translation.types.d.ts` (`ReviewItem`) | sí |
| Trabajo | tabla | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | sí |
| Mensaje | tablas | `src/database/prisma/schemas/resilientmq.prisma` | sí |
| Cambios de estado de solicitudes e idiomas | clase | `src/modules/requests/request-ledger.ts:40` | sí |
| Entrada y lectura de solicitudes | clase | `src/modules/requests/requests.service.ts:36` | sí |
| Traducción inmediata | clase | `src/modules/requests/immediate-translation.service.ts:21` | sí |
| Vistas de las solicitudes | clase | `src/modules/requests/request.views.ts:9` | sí |
| API HTTP | controladores | `src/modules/requests/translations.controller.ts:22`, `src/modules/requests/engine-info.controller.ts:10`, `src/modules/operations/operations.controller.ts:10`, `src/modules/contracts/contracts.controller.ts:12` | sí |
| Órdenes | clases | `src/modules/orders/order-subscriber.service.ts:29`, `src/modules/orders/order-intake.ts:26`, `src/modules/events/storable-inbox.ts:16`, `src/modules/requests/order-intake.runner.ts:29` | sí |
| Alertas de trabajos fallidos | clase | `src/modules/requests/job-failure-notice.ts:11` | sí |
| Piezas, documentos, bloques | clases | `src/modules/content/content-units.ts:9`, `src/modules/content/document-codec.ts:36`, `src/modules/content/block-planner.ts:12` | sí |
| Partes y formatos de un resultado | clases | `src/modules/assembly/content-parts.ts:15`, `src/modules/assembly/timed-text-formats.ts:7` | sí |
| Ejecutores de una solicitud | clases | `src/modules/translation/plan.runner.ts:32`, `src/modules/translation/block.runner.ts:43`, `src/modules/translation/assembly.runner.ts:37` | sí |
| Respuestas guardadas y posiciones rotas | métodos | `src/modules/translation/block.runner.ts:127` (`problemOf`), `src/modules/translation/block.runner.ts:149` (`brokenOf`) | sí |
| Veredicto sobre un error del motor | clase | `src/modules/translation/engine-outcomes.ts:41` | sí |
| Cliente del motor | clase | `src/modules/engine/engine.client.ts:55` | sí |
| Bandeja de salida y publicador | clases | `src/modules/events/event-outbox.ts:24`, `src/modules/events/event-publisher.service.ts:17` | sí |
| Firmas | clases | `src/modules/events/security/` | sí |
| Cola de trabajos | clase | `src/modules/queue/process-queue.service.ts:25` | sí |
| Worker, reparto justo y retención | clases | `src/modules/worker/service.worker.ts:57`, `src/modules/worker/block-fair-share.ts:42`, `src/modules/worker/runners/retention.runner.ts:18` | sí |
| Contratos servidos | clase | `src/modules/contracts/contract-documents.ts:17` | sí |
| Credenciales y permisos | clases | `src/modules/auth/` | sí |
| Configuración por proceso | esquemas | `src/config/schemas/` | sí |
| Motor de traducción | clase | `engine/translation_engine/engine.py:40` | sí |
| Traducciones rotas | funciones | `engine/translation_engine/text.py:55` (`looks_broken`), `engine/translation_engine/engine.py:103` (`_translate_checked`) | sí |
| Catálogo de modelos y rutas | módulos | `engine/translation_engine/library.py`, `engine/translation_engine/catalogue.py:89` | sí |
| Interfaz del motor | módulo | `engine/translation_engine/server.py:27` | sí |
| Contrato de la API HTTP | fichero | `docs/api/openapi.yaml` | sí |
| Contrato de los mensajes | fichero | `docs/api/asyncapi.yaml` | sí |
