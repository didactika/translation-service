---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Mapa del código

| Elemento del modelo | Tipo | Ubicación en el código | Verificado |
| --- | --- | --- | --- |
| Request, Target, Block, Result | tablas | `src/database/prisma/schemas/translation.prisma` | sí |
| Job | tabla | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | sí |
| Message | tablas | `src/database/prisma/schemas/resilientmq.prisma` | sí |
| Cambios de estado de solicitudes e idiomas | clase | `src/modules/requests/request-ledger.ts` | sí |
| Entrada y lectura de solicitudes | clase | `src/modules/requests/requests.service.ts` | sí |
| Traducción inmediata | clase | `src/modules/requests/immediate-translation.service.ts` | sí |
| Vistas de las solicitudes | clase | `src/modules/requests/request.views.ts` | sí |
| API HTTP | controladores | `src/modules/requests/translations.controller.ts`, `engine-info.controller.ts`, `src/modules/operations/operations.controller.ts` | sí |
| Órdenes | clase | `src/modules/orders/order-subscriber.service.ts`, `order-intake.ts`, `src/modules/events/storable-inbox.ts`, `src/modules/requests/order-intake.runner.ts` | sí |
| Piezas, documentos, bloques | clases | `src/modules/content/` | sí |
| Partes y formatos de un resultado | clases | `src/modules/assembly/` | sí |
| Ejecutores de una solicitud | clases | `src/modules/translation/` | sí |
| Cliente del motor | clase | `src/modules/engine/engine.client.ts` | sí |
| Bandeja de salida y publicador | clases | `src/modules/events/event-outbox.ts`, `event-publisher.service.ts` | sí |
| Firmas | clases | `src/modules/events/security/` | sí |
| Cola de trabajos | clase | `src/modules/queue/process-queue.service.ts` | sí |
| Worker y retención | clases | `src/modules/worker/service.worker.ts`, `runners/retention.runner.ts` | sí |
| Credenciales y permisos | clases | `src/modules/auth/` | sí |
| Configuración por proceso | esquemas | `src/config/schemas/` | sí |
| Motor de traducción | paquete | `engine/translation_engine/` | sí |
| Catálogo de modelos y rutas | módulos | `engine/translation_engine/library.py`, `catalogue.py` | sí |
| Contrato de la API HTTP | fichero | `docs/api/openapi.yaml` | sí |
| Contrato de los mensajes | fichero | `docs/api/asyncapi.yaml` | sí |
