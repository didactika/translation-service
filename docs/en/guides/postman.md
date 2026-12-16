---
title: Postman
summary: How to call the service from Postman with the collection of the repository, setting the address and the key as collection variables, and what each folder and request does and answers.
order: 100
---

Postman is a desktop and web application for sending HTTP requests by hand. The repository ships a ready *collection* for it, a saved group of requests, written from the OpenAPI document of the service. This guide imports it and walks through the main requests. A *collection variable* is a value every request of the collection can use, written `{{name}}`.

## What you need

| What | Where to get it |
|---|---|
| The collection | [Postman collection](asset:postman/translation-service.postman_collection.json), or `docs/_assets/postman/translation-service.postman_collection.json` in the repository |
| The address of the service | For a local installation, `http://localhost:3000` |
| A service key | See [Authentication](page:guides/authentication). For every request of this guide it needs `translations:read`, `translations:write` and `operations:read` |

The collection is written by `tools/build-postman.mjs` from `docs/api/openapi.yaml`, and the checks of the repository fail when it does not match the contract. It holds one folder per group of operations of the contract, one request per operation and per example body, and every example answer of the contract saved with its request.

## 1. Import the collection

1. In Postman choose **Import**.
2. Select the file `translation-service.postman_collection.json`.

Postman creates the collection "Translation service API".

## 2. Set the address and the key

Open the collection and go to its **Variables** tab:

| Variable | Value | Meaning |
|---|---|---|
| `baseUrl` | `http://localhost:3000`, or the address of your deployment | Where the API answers. Every request starts with `{{baseUrl}}` |
| `key` | Your service key, `svk_…`, or a token | Empty in the file. Keep its value out of shared workspaces |

The collection already uses **Bearer Token** authorization with `{{key}}` as the token, and every request inherits it. The two health requests are marked to send no credential.

## 3. The folders and requests

| Folder | Request | Call | Scope |
|---|---|---|---|
| `translations` | Ask for a translation | `POST /v1/translations`, with timed segments into two languages | `translations:write` |
| `translations` | Ask for a translation (A Markdown document) | `POST /v1/translations`, with a Markdown document | `translations:write` |
| `translations` | Ask for a translation (Loose texts) | `POST /v1/translations`, with loose texts | `translations:write` |
| `translations` | List translations, newest first | `GET /v1/translations` | `translations:read` |
| `translations` | Read a translation: status, history and the state of each target language | `GET /v1/translations/:uuid` | `translations:read` |
| `translations` | Cancel a translation and erase what is left of it | `DELETE /v1/translations/:uuid` | `translations:write` |
| `translations` | Read the result of one target language | `GET /v1/translations/:uuid/targets/:language/result` | `translations:read` |
| `immediate` | Translate short loose texts at once | `POST /v1/translate` | `translations:write` |
| `engine` | Every pair the service translates, with the model and the score of its route | `GET /v1/routes` | `translations:read` |
| `engine` | The languages the service translates, each with the languages it translates into | `GET /v1/languages` | `translations:read` |
| `engine` | The capacity of the translation engine: slots, threads, batch size, memory and models | `GET /v1/operations/engine` | `operations:read` |
| `contracts` | The contract of this HTTP API, as JSON | `GET /v1/openapi.json` | `translations:read` |
| `contracts` | The contract of this HTTP API, as YAML | `GET /v1/openapi.yaml` | `translations:read` |
| `contracts` | The contract of the messages of the service, as JSON | `GET /v1/asyncapi.json` | `translations:read` |
| `contracts` | The contract of the messages of the service, as YAML | `GET /v1/asyncapi.yaml` | `translations:read` |
| `operations` | Work waiting and in progress, by job type | `GET /v1/operations/queue` | `operations:read` |
| `operations` | Metrics of the service | `GET /v1/operations/metrics` | `operations:read` |
| `operations` | The process is up | `GET /health/live` | None |
| `operations` | The process can serve | `GET /health/ready` | None |

Each request shows, in its description, what it does and the scope it needs. The examples of answers of the contract are saved under each request, such as `201 queued` or `409 notReady`: open them to see what an answer looks like before you send anything.

## 4. Check the connection

Send **The process can serve**. It needs no key:

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Then send **The capacity of the translation engine…**. A `200` with the slots and the models confirms that the key works and that the API reaches the engine. A `401` means the variable `key` is empty or wrong; a `503` with `engine_unavailable`, that the engine does not answer.

## 5. Translate at once

Open **Translate short loose texts at once**. Its body is:

```json
{ "source_language": "es", "target_language": "en", "texts": ["Guardar", "Cancelar"] }
```

Send it. The answer is `200` with the texts translated in the same order and the route that translated them. Change the texts and the languages to try others.

## 6. Ask for a translation

Open **Ask for a translation**. Its body is the example of timed segments of the contract, with a fixed `request.uuid`:

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01", "priority": "normal" },
  "source_language": "es",
  "target_languages": ["en", "fr"],
  "content": {
    "type": "segments",
    "items": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
    ]
  }
}
```

The first time, the answer is `201 Created` with the request in the status `queued`. Sending it again answers `200` with the same request and creates no new work. To ask for a new translation, replace the `uuid` with `{{$guid}}`, which Postman fills with a new uuid on every send, or remove `request.uuid` and let the service create one.

The two other requests of the same name send a Markdown document and loose texts. They have no `request.uuid`, so each send creates a new translation.

## 7. Follow it and read the result

Open **Read a translation…**. In the **Params** tab, the path variable `uuid` holds the uuid of the example; set it to the `uuid` of your translation. Send it every few seconds until `status` is `completed`, `partially_completed`, `failed` or `canceled`. To avoid copying the uuid into every request, add a collection variable `uuid` and write `{{uuid}}` as the value of the path variable.

Then open **Read the result of one target language**. Set the path variables `uuid` and `language` (`en` in the example). The query parameter `format` is present but disabled: tick it and choose `json`, `vtt`, `srt` or `text`. Without it the answer is JSON.

| Answer | Meaning |
|---|---|
| `200` | The result |
| `409 result_not_ready` | The language is not done yet |
| `410 result_expired`, `result_canceled`, `result_failed` | There is no result: it passed its retention, the translation was canceled, or the language failed |
| `422 format_unsupported` | The format does not fit the kind of content, such as `vtt` for a document |

## 8. List, cancel and look at the service

**List translations, newest first** has five query parameters, `page`, `limit`, `cursor`, `status` and `reference`, all disabled, with example values. Tick only the ones you use, never `page` with `cursor`, and set their values: an example value left ticked filters the list by that value, or starts it at the wrong place. The answer is HAL: `data`, `pagination` and `_links`.

**Cancel a translation…** answers `202` with the translation in the status `canceled`, and erases its results.

| Request | Shows |
|---|---|
| **Every pair the service translates…** | Each route with its model and score |
| **The languages the service translates…** | Each language with the languages it translates into |
| **Work waiting and in progress, by job type** | Jobs by type and status |
| **Metrics of the service** | Messages, queue and calls to the engine in the last hour. Add the header `Accept: text/plain` for the Prometheus format |

## Import the OpenAPI document instead

The OpenAPI document can be imported directly: **Import**, then the file `docs/api/openapi.yaml` of the repository or the [OpenAPI document](asset:api/openapi.yaml), and choose to create a **Postman Collection**. Postman then writes its own collection; how it names and groups the requests and whether it creates the variables depends on its import settings. Create the variables `baseUrl` and `key`, set the authorization of the collection to **Bearer Token** with `{{key}}`, and make sure every request starts with `{{baseUrl}}`. The collection of the repository already has all of this.

## When a request fails

| Answer | Cause | What to do |
|---|---|---|
| `401 unauthorized` | The `key` variable is empty or wrong, or the request does not inherit the authorization | Check the variable and the **Authorization** tab |
| `403 insufficient_scope` | The key lacks the scope; `detail` names it | Use a key with that scope |
| `400 invalid_request` | The body or a parameter does not match the contract; `detail` names the field | Correct it |
| `404 not_found` | The path variable `uuid` is not a translation of this key | Check the `uuid` |
| `409 request_uuid_taken` | Another requester already used the `request.uuid` of the body | Use a new uuid |
| No answer | `baseUrl` is wrong or the service is not running | Check `baseUrl` with the health request |
