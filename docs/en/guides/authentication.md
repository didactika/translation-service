---
title: Authentication
summary: How to create, rotate, expire and revoke service keys, how to accept the tokens of an identity provider, and how to check that a credential works.
order: 10
---

Every call to the API, except the health routes, carries a credential in the header `Authorization: Bearer <credential>`. This guide shows how to manage both kinds of credential: service keys and tokens. [Security](page:concepts/security) explains how they are checked.

## Create a service key

The image of the control plane holds a `keys` command. With Docker Compose, from `etc/compose`:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes translations:read,translations:write --expires 2027-12-31T00:00:00Z
```

From a copy of the repository, after `npm ci` and `npm run build`, the same command is `node dist/main.keys.js --id ingest --scopes …`.

| Option | Required | Meaning |
|---|---|---|
| `--id` | Yes | The name of the key: letters, digits, `_` and `-`, up to 64 characters, starting with a letter or a digit. It identifies the requester: requests made with the key belong to `key:<id>` |
| `--scopes` | Yes | The scopes, separated by commas: `translations:read`, `translations:write`, `translations:read_all`, `operations:read` |
| `--expires` | No | A date, or a date and time with `Z` or an offset, in ISO 8601, after which the key stops working |

The command prints the key and the entry for the keys file:

```text
Key (shown once, give it to whoever will use it):
svk_ingest.…

Entry for AUTH_KEYS_FILE:
{
  "id": "ingest",
  "hash": "$argon2id$…",
  "scopes": ["translations:read", "translations:write"],
  "expires_at": "2027-12-31T00:00:00.000Z"
}
```

Nothing is written anywhere. Give the key to whoever will use it, and add the entry to the list `keys` of the file named by `AUTH_KEYS_FILE`:

```json
{
  "keys": [
    { "id": "admin", "hash": "$argon2id$…", "scopes": ["translations:read", "translations:write", "operations:read"] },
    { "id": "ingest", "hash": "$argon2id$…", "scopes": ["translations:read", "translations:write"], "expires_at": "2027-12-31T00:00:00.000Z" }
  ]
}
```

The API reads the file again within `AUTH_KEYS_RELOAD_SECONDS` (30 seconds): the new key works without a restart. In Kubernetes the file comes from the secret `translation-service-keys`; in the example overlay, from `secrets/keys.json`.

### Choose the scopes

| Who | Scopes |
|---|---|
| An application that asks for translations and reads them | `translations:read`, `translations:write` |
| A dashboard that reads every translation, also those asked for by orders | `translations:read`, `translations:read_all` |
| Monitoring | `operations:read` |
| An operator who tries everything | All four |

Give each application its own key: its requests are then its own, and one key can be revoked without touching the others.

## Rotate a key

1. Create a new key with a new `id`, for example `ingest-2027`.
2. Add its entry to the file, next to the old one.
3. Give the new key to the application and wait until it uses it.
4. Remove the old entry.

Requests belong to the identity that made them, `key:<id>`. Requests made with the old key are not visible with the new one unless it has `translations:read_all`. To keep the same identity, create the new key with the same `id` and replace the `hash` of the entry: the old key stops working as soon as the file is read again.

## Revoke a key

Remove its entry from the file, or add `"disabled": true` to it. The key stops working once the file is read again, within `AUTH_KEYS_RELOAD_SECONDS`.

A key with `expires_at` stops working at that moment without any change to the file.

If the file cannot be read, for example because it is not valid JSON, the API keeps the keys it had and writes the problem to its log. Check the log after each change.

## Accept tokens of an identity provider

Set these variables in the API:

| Variable | Value |
|---|---|
| `AUTH_JWT_ISSUER` | The issuer, exactly as in the `iss` claim of its tokens |
| `AUTH_JWT_AUDIENCE` | The audience the tokens must name in `aud` |
| `AUTH_JWT_JWKS_URL` | The address where the issuer publishes its public keys |
| `AUTH_JWT_PUBLIC_KEY_FILE` | Instead of the address: a file with the public key, as JWKS or PEM |
| `AUTH_JWT_ALGORITHMS` | The signature algorithms to accept; `RS256,PS256,ES256,EdDSA` by default. Narrow it to the one of your issuer |
| `AUTH_JWT_SCOPE_CLAIM` | The claim that carries the scopes; `scope` by default |

The tokens must carry `sub` and `exp`. Their scopes go in the scope claim, as text separated by spaces or as a list:

```json
{
  "iss": "https://identity.example.org",
  "aud": "translation-service",
  "sub": "client-100001",
  "exp": 1797638400,
  "scope": "translations:read translations:write"
}
```

Requests made with this token belong to `token:client-100001`. Service keys and tokens can be used together.

## Check a credential

```bash
curl -H "authorization: Bearer svk_ingest.…" https://translation.example.org/v1/translations?limit=1
```

| Answer | Meaning |
|---|---|
| `200` | The credential works and has `translations:read` |
| `401 unauthorized` | There is no credential, it is wrong, revoked or expired, or the token does not pass the checks |
| `403 insufficient_scope` | The credential works but lacks the scope; `detail` names it |
| `429 rate_limited` | More than `RATE_LIMIT_PER_MINUTE` calls in a minute from this identity |

Every refused call is written to the audit log of the service, with the identity, the route and the result.
