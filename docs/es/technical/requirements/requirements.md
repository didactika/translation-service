---
id: RQ
status: draft
origin: code
sourceOfTruth: code
---

# Catálogo de requisitos

## Funcionales

| ID | Requisito | Prioridad | Origen | Casos de uso |
| --- | --- | --- | --- | --- |
| RF-001 | Un solicitante puede traducir unos pocos textos cortos en la misma llamada, sin que se guarde nada. | Imprescindible | `TranslationsController.translate`, `ImmediateTranslationService` | UC-001 |
| RF-002 | Un solicitante puede pedir la traducción de textos sueltos, segmentos con tiempos o un documento en texto plano, Markdown o HTML a uno o varios idiomas, con su propio `request.uuid`, una `reference` y una prioridad. | Imprescindible | `TranslationsController.create` | UC-002 |
| RF-003 | El servicio traduce cada pieza desde su propio idioma, conserva los tiempos de los segmentos y las marcas de los documentos, y hace avanzar cada idioma de destino por su cuenta. | Imprescindible | `PlanRunner`, `BlockRunner`, `AssemblyRunner` | UC-004 |
| RF-004 | El operador elige los modelos por configuración, entre OPUS-MT, NLLB-200 y M2M100, o con un fichero de rutas que asigna cada par al mejor modelo. | Imprescindible | `engine/translation_engine/library.py`, `catalogue.py` | UC-004 |
| RF-005 | Un solicitante puede leer el estado, el historial y los idiomas de una solicitud y listar sus solicitudes por estado o `reference`, página a página. | Imprescindible | `RequestsService.get`, `list` | UC-005 |
| RF-006 | Un solicitante puede leer el resultado de cada idioma en cuanto termina: segmentos como JSON, WebVTT, SubRip o texto; un documento en su propio formato; textos como JSON. | Imprescindible | `RequestsService.result`, `TimedTextFormats` | UC-006 |
| RF-007 | Otro servicio puede pedir una traducción y cancelarla con las órdenes `translate_content` y `cancel_translation` del bus de mensajes. | Imprescindible | `OrderSubscriberService` | UC-003, UC-007 |
| RF-008 | El servicio publica `translation_started`, un `translation_completed` o `translation_failed` por idioma, `translation_request_completed`, `translation_canceled` y `notification_generated`. | Imprescindible | `EventOutbox`, `EventPublisherService` | UC-003, UC-009 |
| RF-009 | Una solicitud se puede cancelar por HTTP o por orden; su trabajo se detiene y su contenido y sus resultados se borran. | Imprescindible | `RequestLedger.cancel` | UC-007 |
| RF-010 | Un solicitante puede leer las rutas del servicio, cada par con su modelo y su puntuación, y los idiomas con sus destinos. | Recomendable | `EngineInfoController.routes`, `languages` | UC-008 |
| RF-011 | El operador puede leer la salud, la cola, las métricas como JSON o texto de Prometheus, y la capacidad del motor. | Imprescindible | `OperationsController`, `EngineInfoController.capacity` | UC-009 |
| RF-012 | El servicio borra resultados, solicitudes, trabajos, registros de llamadas, entradas de auditoría, mensajes y métricas cuando superan su retención. | Imprescindible | `RetentionRunner` | UC-009 |
| RF-013 | El operador puede crear claves de servicio y las claves que firman los mensajes con el comando `keys`. | Imprescindible | `main.keys` | UC-010 |

## No funcionales

| ID | Atributo de calidad | Requisito | Medida | Prioridad |
| --- | --- | --- | --- | --- |
| RNF-001 | Rendimiento | El modelo es el único cuello de botella. | Sin modelo, el plano de control atendió unas 1.275 traducciones de segmento por segundo en una estación de trabajo de 32 núcleos con 24 GiB para Docker | Imprescindible |
| RNF-002 | Calidad | Tan bueno como el mejor motor medido, en procesadores. | OPUS-MT: COMET 87,4 frente a 87,7 del mejor motor medido, a 171 palabras por segundo en 8 núcleos | Imprescindible |
| RNF-003 | Fiabilidad | Un fallo repite como mucho los bloques que estaban en curso, ningún trabajo se hace dos veces y un idioma que falla no frena a los demás. | Trabajos reservados con `FOR UPDATE SKIP LOCKED` bajo una reserva con plazo; probado con un idioma que falla y los demás que terminan | Imprescindible |
| RNF-004 | Capacidad | El motor nunca se queda sin memoria; admite trabajo por huecos dentro de `ENGINE_MEMORY_SHARE` y responde `429` cuando está lleno. | `engine/translation_engine/capacity.py`, `admission.py` | Imprescindible |
| RNF-005 | Seguridad | Todas las rutas salvo las de salud necesitan una clave de servicio o un token con su permiso, y el motor no tiene puerto público. | `AuthGuard`, `@RequireScope`; motor accesible solo con su token en la red interna | Imprescindible |
| RNF-006 | Seguridad | Los mensajes se pueden firmar y comprobar, cada cosa por separado y solo si se configura. | `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_TRUSTED_KEYS_FILE` | Recomendable |
| RNF-007 | Privacidad | El contenido se borra al terminar su solicitud, los resultados tras `RESULT_RETENTION_HOURS`, y ni el registro de llamadas ni el de auditoría guardan contenido o credenciales. | `RequestLedger`, `RetentionRunner`, `AuditService` | Imprescindible |
| RNF-008 | Operabilidad | Cada proceso valida solo las variables que lee y se detiene al arrancar con todos los problemas listados. | `src/config/environment.validator.ts` | Imprescindible |
| RNF-009 | Interoperabilidad | La API HTTP sigue OpenAPI 3.1 y los mensajes AsyncAPI 3.0, y las pruebas contrastan el servicio con ambos. | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml`, `tests/contract/` | Imprescindible |
