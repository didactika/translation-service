---
title: Compatibility
summary: The versions of Node.js, Python, PostgreSQL, RabbitMQ and of the API and message contracts the service works with, and how to upgrade.
order: 60
---

This page describes the `main` branch of the repository. The latest release, `1.0.0`, and its published images do not have the changes listed as unreleased in `CHANGELOG.md`.

## Runtime and infrastructure

| Component | Version | Notes |
|---|---|---|
| Node.js | 20.19 or later | The images of the control plane use `node:24-alpine`, and the continuous integration runs on Node.js 24 |
| Python | 3.12 | The image of the translation engine uses `python:3.12-slim` |
| PostgreSQL | 17 | The version of the Compose file and of the tests |
| RabbitMQ | 4 | The version of the Compose file and of the tests. Only needed for orders and events |

## Contracts

| Contract | Version | File |
|---|---|---|
| HTTP API, under `/v1` | OpenAPI 3.1.0, contract version 1.0.0 | [OpenAPI document](asset:api/openapi.yaml) |
| Messages | AsyncAPI 3.0.0, contract version 1.0.0 | [AsyncAPI document](asset:api/asyncapi.yaml) |

The contract version does not change with the unreleased breaking changes: read `CHANGELOG.md` before upgrading a client.

## Other services

The service needs no other service of the organisation. The content to translate travels in each request or order, and its translation engine is part of this repository.

## Upgrade from 1.0.0

1. Read the `Unreleased` section of `CHANGELOG.md`.
2. Adapt the clients of the API and the consumers of the events. Among the changes: `GET /v1/translations` answers a HAL page (`data`, `pagination`, `_links`) instead of `{ items, next_cursor }`, a request ends `completed` only when every language is done and there is the new status `partially_completed`, the result of a canceled or failed language answers `410 result_canceled` or `410 result_failed`, and `POST /v1/translate` no longer answers `422 translation_broken`: it names the broken texts in `errors`.
3. Update the configuration and the dashboards:

   | Before | Now |
   |---|---|
   | `RETENTION_OUTBOUND_CALL_DAYS` | `RETENTION_ENGINE_CALL_DAYS` |
   | `RETENTION_DELETED_RECORD_DAYS` | Removed |
   | Metric `outbound_calls` | `engine_calls` |

4. Stop the processes of the old version: the migrations rename a table they write.
5. Run the migration image of the new version. `1.0.0` has one migration and `main` adds 10.
6. Start the new processes, the translation engine included.

One migration can stop, and says why:

| Migration | Stops when | What to do |
|---|---|---|
| `20261215100000_drop_deleted_record` | `operations.deleted_record` holds rows | Find out where they came from before running it again |

Expected result: the migration ends without errors, and `GET /health/ready` answers `200`.
