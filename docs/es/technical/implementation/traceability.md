---
title: Trazabilidad
summary: Dónde reside en el código cada caso de uso, cada regla de negocio y cada comportamiento del motor, y qué pruebas lo cubren.
order: 10
---

# Trazabilidad

Este documento lleva cada requisito al código que lo implementa y a las pruebas que lo cubren. Los casos de uso y las reglas son los de [Casos de uso](../requirements/use-cases.md).

Las rutas se dan desde `src/modules/` para el plano de control y desde `tests/` para sus pruebas. El motor y sus pruebas están en `engine/`.

## Casos de uso

| Requisito | Código | Pruebas |
|---|---|---|
| UC-1 Textos cortos al momento | `requests/immediate-translation.service.ts`, `requests/translations.controller.ts` | `integration/translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-2 Pedir una traducción | `requests/requests.service.ts`, `requests/request.schemas.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| UC-3 Traducir | `translation/plan.runner.ts`, `translation/block.runner.ts`, `translation/assembly.runner.ts`, `content/*` | `integration/translations.spec.ts`, `unit/content.spec.ts`, `engine/tests` |
| UC-4 Seguir y leer | `requests/requests.service.ts`, `requests/request.views.ts`, `assembly/subtitle-formats.ts` | `integration/translations.spec.ts`, `contract/openapi.spec.ts` |
| UC-5 Cancelar | `requests/request-ledger.ts` | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| UC-6 Órdenes y eventos | `orders/order-subscriber.service.ts`, `events/*`, `assembly/content-parts.ts` | `integration/orders.spec.ts`, `integration/publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-7 Operar | `operations/*`, `requests/engine-info.controller.ts`, `worker/service.worker.ts`, `worker/runners/retention.runner.ts` | `integration/worker.spec.ts` |

## Reglas de negocio

| Regla | Código | Pruebas |
|---|---|---|
| BR-1 Límites de la traducción inmediata | `requests/immediate-translation.service.ts` | `integration/translations.spec.ts` |
| BR-2 Un `request.uuid` repetido no crea trabajo nuevo | `requests/requests.service.ts` | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| BR-3 Límites de una solicitud | `requests/requests.service.ts` (`check`) | `integration/translations.spec.ts`, `integration/orders.spec.ts` |
| BR-4 Cada fragmento desde su propio idioma | `translation/plan.runner.ts`, `translation/assembly.runner.ts`, `content/block-planner.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-5 Un par sin ruta falla por separado | `translation/plan.runner.ts`, `requests/request-ledger.ts` | `integration/translations.spec.ts` |
| BR-6 Se conservan los tiempos y los formatos | `content/content-units.ts`, `content/document-codec.ts` | `unit/content.spec.ts`, `integration/translations.spec.ts` |
| BR-7 Un motor ocupado o que falla | `translation/engine-outcomes.ts`, `queue/base.worker.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-8 Cierre de una solicitud | `requests/request-ledger.ts` (`closeIfDone`) | `integration/translations.spec.ts`, `integration/worker.spec.ts` |
| BR-9 Solo las solicitudes propias | `requests/requests.service.ts` | `integration/translations.spec.ts` |
| BR-10 Órdenes en cualquier orden | `requests/requests.service.ts` (`cancelOrder`) | `integration/orders.spec.ts` |
| BR-11 Contenido en partes | `assembly/content-parts.ts`, `translation/assembly.runner.ts` | `integration/translations.spec.ts`, `unit/content.spec.ts` |
| BR-12 Eventos con su cambio | `events/event-outbox.ts` | `integration/publisher.spec.ts` |
| BR-13 Trabajos fallidos | `worker/service.worker.ts` | `integration/worker.spec.ts` |

## El motor

| Comportamiento | Código, en `engine/translation_engine/` | Pruebas, en `engine/tests/` |
|---|---|---|
| Modelos incorporados y un archivo de rutas en el que gana la mejor puntuación | `library.py`, `catalogue.py` | `test_catalogue.py` |
| A un modelo de muchos a muchos se le indican los dos idiomas, y un idioma que no conoce se rechaza antes de arrancar | `models/multilingual.py`, `catalogue.py` | `test_catalogue.py` |
| Los pesos en su revisión no se vuelven a obtener | `models/weights.py` | `test_catalogue.py` |
| Ranuras limitadas por la memoria de los modelos | `capacity.py`, `catalogue.py` | `test_catalogue.py` |
| Segmentos unidos en frases y repartidos de nuevo, conservando su número | `sentences.py`, `text.py`, `engine.py` | `test_text.py`, `test_server.py` |
| Traducciones rotas traducidas de nuevo sin repetición | `text.py`, `engine.py` | `test_text.py`, `test_server.py` |
| Un motor lleno rechaza de inmediato; un par sin ruta se rechaza | `admission.py`, `engine.py` | `test_server.py` |
| El token en todas las rutas salvo la de estado de salud; las llamadas mal formadas se rechazan | `server.py` | `test_server.py` |

Las pruebas del plano de control se comunican con un sustituto del motor que tiene la misma interfaz, `tests/support/fake-engine.ts`; las pruebas del motor usan el modelo sin pesos.

## Configuración y contratos

| Tema | Código | Pruebas |
|---|---|---|
| Variables validadas por proceso, y `.env.example` con todas las variables que lee un proceso | `src/config/schemas/*.ts`, `src/config/environment.validator.ts`, `.env.example` | `unit/environment-example.spec.ts` |
| Claves de servicio y tokens | `auth/*` | `unit/auth.spec.ts` |
| Contratos OpenAPI y AsyncAPI | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml` | `contract/openapi.spec.ts`, `contract/asyncapi.spec.ts`, `tools/validate-contracts.mjs` |
| Colección de Postman generada a partir del contrato | `tools/build-postman.mjs` | `node tools/build-postman.mjs --check` en las comprobaciones del repositorio |
