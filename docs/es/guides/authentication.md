---
title: Autenticación
summary: Cómo crear, rotar, hacer caducar y revocar claves de servicio, cómo aceptar los tokens de un proveedor de identidad y cómo comprobar que una credencial funciona.
order: 10
---

Todas las llamadas a la API, salvo las rutas de estado de salud, llevan una credencial en la cabecera `Authorization: Bearer <credential>`. Esta guía muestra cómo gestionar los dos tipos de credencial: claves de servicio y tokens. [Seguridad](page:concepts/security) explica cómo se comprueban.

## Crear una clave de servicio

La imagen del plano de control contiene una orden `keys`. Con Docker Compose, desde `etc/compose`:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes translations:read,translations:write --expires 2027-12-31T00:00:00Z
```

Desde una copia del repositorio, después de `npm ci` y `npm run build`, la misma orden es `node dist/main.keys.js --id ingest --scopes …`.

| Opción | Obligatoria | Significado |
|---|---|---|
| `--id` | Sí | El nombre de la clave: letras, dígitos, `_` y `-`, hasta 64 caracteres, empezando por una letra o un dígito. Identifica al solicitante: las solicitudes hechas con la clave pertenecen a `key:<id>` |
| `--scopes` | Sí | Los ámbitos, separados por comas: `translations:read`, `translations:write`, `translations:read_all`, `operations:read` |
| `--expires` | No | Una fecha, o una fecha y hora con `Z` o un desfase, en ISO 8601, a partir de la cual la clave deja de funcionar |

La orden imprime la clave y la entrada para el archivo de claves:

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

No se escribe nada en ningún sitio. Entregue la clave a quien vaya a usarla y añada la entrada a la lista `keys` del archivo que indica `AUTH_KEYS_FILE`:

```json
{
  "keys": [
    { "id": "admin", "hash": "$argon2id$…", "scopes": ["translations:read", "translations:write", "operations:read"] },
    { "id": "ingest", "hash": "$argon2id$…", "scopes": ["translations:read", "translations:write"], "expires_at": "2027-12-31T00:00:00.000Z" }
  ]
}
```

La API vuelve a leer el archivo en un plazo de `AUTH_KEYS_RELOAD_SECONDS` (30 segundos): la clave nueva funciona sin reiniciar. En Kubernetes, el archivo procede del secreto `translation-service-keys`; en el overlay de ejemplo, de `secrets/keys.json`.

### Elegir los ámbitos

| Quién | Ámbitos |
|---|---|
| Una aplicación que pide traducciones y las lee | `translations:read`, `translations:write` |
| Un panel que lee todas las traducciones, también las pedidas mediante órdenes | `translations:read`, `translations:read_all` |
| La monitorización | `operations:read` |
| Un operador que lo prueba todo | Los cuatro |

Dé a cada aplicación su propia clave: así sus solicitudes son solo suyas, y una clave puede revocarse sin tocar las demás.

## Rotar una clave

1. Cree una clave nueva con un `id` nuevo, por ejemplo `ingest-2027`.
2. Añada su entrada al archivo, junto a la antigua.
3. Entregue la clave nueva a la aplicación y espere hasta que la use.
4. Elimine la entrada antigua.

Las solicitudes pertenecen a la identidad que las hizo, `key:<id>`. Las solicitudes hechas con la clave antigua no son visibles con la nueva, salvo que esta tenga `translations:read_all`. Para conservar la misma identidad, cree la clave nueva con el mismo `id` y sustituya el `hash` de la entrada: la clave antigua deja de funcionar en cuanto se vuelve a leer el archivo.

## Revocar una clave

Elimine su entrada del archivo o añádale `"disabled": true`. La clave deja de funcionar en cuanto se vuelve a leer el archivo, en un plazo de `AUTH_KEYS_RELOAD_SECONDS`.

Una clave con `expires_at` deja de funcionar en ese momento sin ningún cambio en el archivo.

Si el archivo no puede leerse, por ejemplo porque no es un JSON válido, la API conserva las claves que tenía y escribe el problema en su registro. Revise el registro después de cada cambio.

## Aceptar los tokens de un proveedor de identidad

Fije estas variables en la API:

| Variable | Valor |
|---|---|
| `AUTH_JWT_ISSUER` | El emisor, exactamente como figura en la afirmación `iss` de sus tokens |
| `AUTH_JWT_AUDIENCE` | La audiencia que los tokens deben indicar en `aud` |
| `AUTH_JWT_JWKS_URL` | La dirección donde el emisor publica sus claves públicas |
| `AUTH_JWT_PUBLIC_KEY_FILE` | En lugar de la dirección: un archivo con la clave pública, en JWKS o PEM |
| `AUTH_JWT_ALGORITHMS` | Los algoritmos de firma que se aceptan; `RS256,PS256,ES256,EdDSA` por defecto. Redúzcalo al de su emisor |
| `AUTH_JWT_SCOPE_CLAIM` | La afirmación que lleva los ámbitos; `scope` por defecto |

Los tokens deben llevar `sub` y `exp`. Sus ámbitos van en la afirmación de ámbitos, como texto separado por espacios o como lista:

```json
{
  "iss": "https://identity.example.org",
  "aud": "translation-service",
  "sub": "client-100001",
  "exp": 1797638400,
  "scope": "translations:read translations:write"
}
```

Las solicitudes hechas con este token pertenecen a `token:client-100001`. Las claves de servicio y los tokens pueden usarse a la vez.

## Comprobar una credencial

```bash
curl -H "authorization: Bearer svk_ingest.…" https://translation.example.org/v1/translations?limit=1
```

| Respuesta | Significado |
|---|---|
| `200` | La credencial funciona y tiene `translations:read` |
| `401 unauthorized` | No hay credencial, es incorrecta, está revocada o ha caducado, o el token no supera las comprobaciones |
| `403 insufficient_scope` | La credencial funciona pero le falta el ámbito; `detail` lo indica |
| `429 rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` llamadas en un minuto desde esta identidad |

Cada llamada rechazada se escribe en el registro de auditoría del servicio, con la identidad, la ruta y el resultado.
