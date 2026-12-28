---
title: Compatibilidad
summary: Las versiones de Node.js, Python, PostgreSQL, RabbitMQ y de los contratos de la API y de los mensajes con las que funciona el servicio, y cómo actualizar.
order: 60
---

Esta página describe la rama `main` del repositorio. La última versión publicada, `1.0.0`, y sus imágenes no incluyen los cambios que `CHANGELOG.md` enumera como no publicados.

## Entorno de ejecución e infraestructura

| Componente | Versión | Notas |
|---|---|---|
| Node.js | 20.19 o posterior | Las imágenes del plano de control usan `node:24-alpine`, y la integración continua se ejecuta con Node.js 24 |
| Python | 3.12 | La imagen del motor de traducción usa `python:3.12-slim` |
| PostgreSQL | 17 | La versión del archivo de Compose y de las pruebas |
| RabbitMQ | 4 | La versión del archivo de Compose y de las pruebas. Solo hace falta para las órdenes y los eventos |

## Contratos

| Contrato | Versión | Archivo |
|---|---|---|
| API HTTP, bajo `/v1` | OpenAPI 3.1.0, versión del contrato 1.0.0 | [Documento OpenAPI](asset:api/openapi.yaml) |
| Mensajes | AsyncAPI 3.0.0, versión del contrato 1.0.0 | [Documento AsyncAPI](asset:api/asyncapi.yaml) |

La versión del contrato no cambia con los cambios incompatibles aún no publicados: lea `CHANGELOG.md` antes de actualizar un cliente.

## Otros servicios

El servicio no necesita ningún otro servicio de la organización. El contenido que se traduce viaja en cada petición u orden, y su motor de traducción forma parte de este repositorio.

## Actualizar desde la 1.0.0

1. Lea la sección `Unreleased` de `CHANGELOG.md`.
2. Adapte los clientes de la API y los consumidores de los eventos. Entre los cambios: `GET /v1/translations` responde una página HAL (`data`, `pagination`, `_links`) en vez de `{ items, next_cursor }`, una solicitud termina `completed` solo cuando todos los idiomas están hechos y hay un estado nuevo, `partially_completed`, el resultado de un idioma cancelado o fallido responde `410 result_canceled` o `410 result_failed`, y `POST /v1/translate` ya no responde `422 translation_broken`: cita los textos rotos en `errors`.
3. Actualice la configuración y los paneles:

   | Antes | Ahora |
   |---|---|
   | `RETENTION_OUTBOUND_CALL_DAYS` | `RETENTION_ENGINE_CALL_DAYS` |
   | `RETENTION_DELETED_RECORD_DAYS` | Eliminada |
   | Métrica `outbound_calls` | `engine_calls` |

4. Detenga los procesos de la versión anterior: las migraciones renombran una tabla en la que escriben.
5. Ejecute la imagen de migración de la versión nueva. La `1.0.0` tiene una migración y `main` añade 10.
6. Arranque los procesos nuevos, incluido el motor de traducción.

Una migración puede detenerse, e indica por qué:

| Migración | Se detiene cuando | Qué hacer |
|---|---|---|
| `20261215100000_drop_deleted_record` | `operations.deleted_record` tiene filas | Averigüe de dónde vienen antes de ejecutarla de nuevo |

Resultado esperado: la migración termina sin errores y `GET /health/ready` responde `200`.
