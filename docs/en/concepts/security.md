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
- A `request.uuid` already used by another requester answers `409 request_uuid_taken`, also to a requester with `translations:read_all`: seeing every request does not make another requester's request its own.
- Only the requester that asked for a translation may cancel it. `translations:read_all` reads the translations of others, never cancels them: `DELETE` answers `404`.

## Limits on requests

Every identity may make `RATE_LIMIT_PER_MINUTE` requests per minute (600 by default), counted over every route together once its credential is checked. Failed authentications are counted by the address they come from, with the same limit; an address past it is answered `429` before any credential is checked, so trying keys costs nothing. The health routes are public and never counted, so that a probe never reads a `429`. Above the limit the API answers `429 rate_limited`. A service key stops working at its `expires_at`, even while it is remembered.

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
| The log of the calls to the engine: duration and result, not the content | `RETENTION_ENGINE_CALL_DAYS` (30 days) |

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

On the message bus, the service should have its own user, allowed to publish only in its namespace and to read only its own queues. Use `amqps`. The next section gives the permissions.

## Securing the messages

Orders and events travel through the message bus. Whoever can publish on the exchange could send an order in the name of another system, and whoever can read the traffic or a queue could read what a message carries. Four layers deal with that. Every one is optional and off by default, and each one is turned on by itself, so they can be adopted one system at a time.

| Layer | Protects against | How to turn it on |
|---|---|---|
| TLS to the broker | Someone on the network reading or changing messages between a process and the broker | `RABBITMQ_URL=amqps://…`, and `NODE_EXTRA_CA_CERTS` when the certificate of the broker comes from a private certificate authority |
| Signatures | A message forged or changed by someone who can publish on the exchange or reach the broker; a system sending a type of message it should not send | `EVENT_SIGNING_KEY_FILE` in the sender; `EVENT_SIGNATURE_CHECK` and `EVENT_TRUSTED_KEYS_FILE` in the receiver |
| Sealed fields | Anyone but the receiver reading a sensitive field: other consumers, the administrators of the broker, its logs and its stored copies | `EVENT_RECIPIENT_KEYS_FILE` in the sender; `EVENT_ENCRYPTION_KEY_FILE` in the receiver |
| Fields refused in clear | A sender that forgot to seal a field the receiver expects sealed | `EVENT_ENCRYPTION_CHECK=require` in the receiver |

TLS protects the messages only on the way. Signatures and sealed fields stay with the message, also inside the broker and its queues.

### Signatures

A *signature* proves who wrote a message and that nobody changed it. The service uses *Ed25519*: the sender keeps a private key and gives every receiver the matching public key. The signature covers the type of the message, which is its routing key, its message id and its whole body, written as canonical JSON (keys sorted, no spaces). Any change to the body makes it fail, and a signed body cannot be reused under another type.

When `EVENT_SIGNING_KEY_FILE` is set, the service signs every message it writes to its outbox, and the publisher sends the signature with it in two headers: `x-signature-key`, the fingerprint of the key, and `x-signature`. Each key of `EVENT_TRUSTED_KEYS_FILE` lists in `types` the message types it may sign, so a system with a valid key still cannot sign the messages of another.

| `EVENT_SIGNATURE_CHECK` | Unsigned order | Order signed by a trusted key allowed for its type | Unknown key, key not allowed for the type, or signature that does not hold |
|---|---|---|---|
| `off` | Taken | Taken | Taken |
| `verify` | Taken | Taken | Rejected |
| `require` | Rejected | Taken | Rejected |

`verify` is meant for the time while the requesters start signing; switch to `require` once all of them do.

### Sealed fields

A sealed field is readable only by its receiver: a text of the form `sealed:v1:<fingerprint>:<data>`, encrypted with a key agreed through *X25519*, derived with *HKDF-SHA256* and used with *AES-256-GCM*, and bound to the type of the message and the path of the field. Other services use it for fields that grant access, such as the address of a file.

The orders and events of this service carry no field that needs sealing: the content to translate travels protected by TLS and by the signature. The variables exist because every service shares the same mechanism. A field that comes sealed anyway is opened with `EVENT_ENCRYPTION_KEY_FILE`, and if none of its keys opens it the order is rejected.

### Keys and rotation

Every key is named by its *fingerprint*: the first 16 bytes of the SHA-256 of its raw public key, written as 32 hexadecimal characters. A receiver finds the key of a message by that fingerprint, so several keys can be valid at once and a key is rotated without stopping the traffic. The files are read only when a process starts: after changing one, restart the processes that read it.

| Key | How to rotate it |
|---|---|
| The signing key of this service | Add the new public key to the `EVENT_TRUSTED_KEYS_FILE` of every consumer, next to the old one, and restart them. Then point `EVENT_SIGNING_KEY_FILE` at the new private key and restart `api`, `worker` and `subscriber`. Remove the old public key once the outbox holds no message signed with it |
| The encryption key of this service | Add the new private key to `EVENT_ENCRYPTION_KEY_FILE`, next to the old one, and restart the processes. Then replace the public key of `translation` in the `EVENT_RECIPIENT_KEYS_FILE` of the other services and restart them. Remove the old private key once no message sealed with it is left in the queues |
| The key of a requester | The requester follows the first row; this service lists its new public key next to the old one in `EVENT_TRUSTED_KEYS_FILE` |

[Events and orders](page:guides/events-and-orders) shows how to create the keys and where each part goes.

### A rejected message

A message refused by any of these checks is acknowledged, written to the log of the subscriber as a warning with its type, its id and the reason, and never retried: trying again would not make it trustworthy. It does not go to the queue `ORDER_DEAD_LETTER_QUEUE`, and the service neither stores nor publishes anything for it, so the requester of a rejected `translate_content` receives no event. [Troubleshooting](page:guides/troubleshooting) lists every reason and what to check.

### Users on RabbitMQ

Give every service its own user on the broker, never a shared one, with permissions limited to what it uses:

| Permission | What the service needs |
|---|---|
| Configure | The exchange `EVENT_EXCHANGE` and its own queues, `ORDER_QUEUE`, `ORDER_RETRY_QUEUE` and `ORDER_DEAD_LETTER_QUEUE`: the publisher and the subscriber declare them when they start |
| Write | The exchange, to publish its events, and its own queues, to move an order to `ORDER_RETRY_QUEUE` or `ORDER_DEAD_LETTER_QUEUE` |
| Read | Its own queues, and the exchange, to bind the order queue to it |
| Topic permissions on the exchange | Publish only routing keys of its namespace, `translation.*`, and bind only to them |

For example, with the default names:

```bash
rabbitmqctl add_user translation '<password>'
rabbitmqctl set_permissions -p <vhost> translation '^(events|translation\.orders.*)$' '^(events|translation\.orders.*)$' '^(events|translation\.orders.*)$'
rabbitmqctl set_topic_permissions -p <vhost> translation events '^translation\.' '^translation\.'
```

A requester needs, in turn, the right to publish the routing keys of the orders it sends, such as `translation.translate_content`. Permissions on the broker limit who may publish; signatures prove who did, even when a user has more rights than it should.
