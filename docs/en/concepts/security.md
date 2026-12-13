---
title: Security
summary: Service keys, tokens and scopes, who sees which translations, the limits on requests, what is checked on input, what is kept, and how each piece is exposed on the network.
order: 60
---

This page describes how the service decides who may do what, what it checks, what it keeps and how its pieces are reached. The steps to create and manage credentials are in [Authentication](page:guides/authentication).

## Credentials

Every route of the API needs `Authorization: Bearer <credential>`, except `GET /health/live` and `GET /health/ready`. Two kinds of credential are accepted, together or apart; at least one must be configured, or the API does not start.

### Service keys

A *service key* is a random credential created by the operator with the `keys` command of the image. It has the form `svk_<id>.<secret>`: the `id` names the key, and the secret is 32 random bytes written in base64url.

| Property | Detail |
|---|---|
| Storage | The keys file (`AUTH_KEYS_FILE`) holds only an Argon2id fingerprint of each secret, never the key |
| Checking | The `id` says which entry to check, so a key costs one check, not one per entry. Checking an Argon2id fingerprint takes tens of milliseconds on purpose |
| Memory | A key that passed is remembered for one minute by the SHA-256 of the whole key, so that a busy client does not pay the check on every call |
| Changes | The file is read again when it changes, at most once every `AUTH_KEYS_RELOAD_SECONDS` (30 seconds); reading it again also forgets the keys remembered. Keys are added, rotated and revoked without a restart |
| Expiry and switch | An entry may carry `expires_at` and `disabled: true` |
| A broken file | A file that cannot be read leaves the keys as they were, and the log says so |

### Tokens

A *JWT* is a signed token issued by an identity provider. With `AUTH_JWT_ISSUER` set, the service accepts tokens of that issuer and checks:

- the signature, with one of the algorithms of `AUTH_JWT_ALGORITHMS` (`RS256`, `PS256`, `ES256`, `EdDSA` by default), against the public keys of the issuer, taken from `AUTH_JWT_JWKS_URL` or from `AUTH_JWT_PUBLIC_KEY_FILE`;
- the issuer (`iss`) and the audience (`aud`, `AUTH_JWT_AUDIENCE`);
- the expiry (`exp`) and the start (`nbf`), with one minute of tolerance for clocks;
- that the claims `sub` and `exp` are present.

The scopes come from the claim named by `AUTH_JWT_SCOPE_CLAIM` (`scope`), as a list or as text separated by spaces.

## Scopes

| Scope | Allows |
|---|---|
| `translations:read` | Read the own translations and their results, the routes and the languages |
| `translations:write` | Ask for and cancel translations, and translate short texts at once |
| `translations:read_all` | Read the translations of every requester, also those asked for by orders |
| `operations:read` | Read the queue, the metrics and the capacity of the engine |

A credential without the scope of a route gets `403 insufficient_scope`, and `detail` names the scope. A route that forgot to name its scope is closed, not open.

## Who sees what

Every request belongs to the identity that asked for it: `key:<id>` for a service key, `token:<sub>` for a token, and `order` for the requests that arrived as orders on the message bus.

- A requester sees, lists, reads and cancels only its own requests.
- A request of another requester answers `404`, as if it did not exist, so that nobody learns what exists by asking.
- With `translations:read_all`, a requester sees every request, including those of orders.
- A `request.uuid` already used by another requester answers `409 request_uuid_taken`.

## Limits on requests

Every identity may make `RATE_LIMIT_PER_MINUTE` requests per minute (600 by default). Calls without a credential, such as the health routes, are counted by address. Above the limit the API answers `429 rate_limited`.

With `TRUST_PROXY=true`, the address of the client is read from the headers a reverse proxy adds. Set it only when the API is behind a proxy you control; otherwise callers could forge their address.

## What is checked on input

| Check | Answer when it fails |
|---|---|
| Every body, path and query is validated against its schema; fields that are not in the contract are refused | `400 invalid_request`, with the first problem in `detail` |
| Language codes: two or three letters, with an optional region | `400 invalid_request` |
| `request.reference` at most 200 characters; `request.uuid` a uuid | `400 invalid_request` |
| Segments: whole, non-negative milliseconds, `end_ms` not before `start_ms` | `400 invalid_request` |
| Size of the content: target languages, pieces, characters | `422 content_too_large` |
| Size of the body: at most `BODY_LIMIT_BYTES` (16 MiB) | `413` |

The reference is given back unchanged in every answer and event: do not put secrets or personal data in it.

Errors are written as `application/problem+json` with a stable `code`. They never carry a stack trace or internal data; an unexpected error answers `500 internal_error` and is written to the log.

## Answers

Every answer of the API carries:

| Header | Value | Why |
|---|---|---|
| `cache-control` | `no-store` | Nothing in between keeps a copy of a translation |
| `x-content-type-options` | `nosniff` | An answer is never read as something it is not |
| `referrer-policy` | `no-referrer` | No address leaks to another site |
| `content-security-policy` | `default-src 'none'; frame-ancestors 'none'` | An answer cannot load anything or be framed |

Browsers may call the API only from the origins listed in `CORS_ORIGINS`; by default none.

## What is kept

| Data | Kept |
|---|---|
| The content of a request | Only while the request is open; it is deleted when the request ends |
| The results | `RESULT_RETENTION_HOURS` after each language was done (seven days by default), or until a cancellation |
| The request without its content | `RETENTION_REQUEST_DAYS` after it ended (30 days) |
| The audit log: who asked for or canceled which translation, and every refused call | `RETENTION_AUDIT_DAYS` (365 days) |
| The log of the calls to the engine: duration and result, not the content | `RETENTION_OUTBOUND_CALL_DAYS` (30 days) |

`POST /v1/translate` stores nothing.

## Network

| Piece | Listens | Who should reach it |
|---|---|---|
| `api` | Port 3000 (`APP_PORT`) | Clients, through your reverse proxy or ingress, with HTTPS |
| `worker`, `subscriber`, `publisher` | Nothing | Nobody |
| Engine | Port 8091 (`ENGINE_PORT`), `engine/v1` | Only the API and the workers |
| PostgreSQL | Its port | Every process of the control plane and the migration |
| RabbitMQ | Its port | The subscriber and the publisher |

The engine has no public port. Every route of `engine/v1` but its health route needs the token shared with the control plane (`ENGINE_TOKEN_FILE` or `ENGINE_TOKEN`, at least 32 characters), compared in constant time.

In the Compose file only the API publishes a port on the machine. In Kubernetes three network policies enforce the table: the API takes traffic from its namespace and from the namespace `ingress`, the engine only from the API and the workers, and the worker, subscriber and publisher from nobody.

Every container runs as a user that is not root, with a read-only root file system, no Linux capabilities and no way to gain privileges.

On the message bus, the service should have its own user, allowed to publish only in its namespace and to read only its own queues. Use `amqps`.
