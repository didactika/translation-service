---
title: Seguridad
summary: Claves de servicio, tokens y ámbitos, quién ve qué traducciones, los límites de peticiones, qué se comprueba en la entrada, qué se conserva y cómo se expone cada pieza en la red.
order: 60
---

Esta página describe cómo decide el servicio quién puede hacer qué, qué comprueba, qué conserva y cómo se llega a sus piezas. Los pasos para crear y gestionar credenciales están en [Autenticación](page:guides/authentication).

## Credenciales

Todas las rutas de la API necesitan `Authorization: Bearer <credential>`, salvo `GET /health/live` y `GET /health/ready`. Se aceptan dos tipos de credencial, juntos o por separado; al menos uno debe estar configurado, o la API no arranca.

### Claves de servicio

Una *clave de servicio* es una credencial aleatoria que crea el operador con la orden `keys` de la imagen. Tiene la forma `svk_<id>.<secret>`: el `id` da nombre a la clave, y el secreto son 32 bytes aleatorios escritos en base64url.

| Propiedad | Detalle |
|---|---|
| Almacenamiento | El archivo de claves (`AUTH_KEYS_FILE`) contiene solo una huella Argon2id de cada secreto, nunca la clave |
| Comprobación | El `id` indica qué entrada comprobar, así que una clave cuesta una comprobación, no una por entrada. Comprobar una huella Argon2id tarda decenas de milisegundos a propósito |
| Memoria | Una clave que ha pasado la comprobación se recuerda durante un minuto por el SHA-256 de la clave completa, para que un cliente con mucha actividad no pague la comprobación en cada llamada |
| Cambios | El archivo se vuelve a leer cuando cambia, como mucho una vez cada `AUTH_KEYS_RELOAD_SECONDS` (30 segundos); al volver a leerlo se olvidan también las claves recordadas. Las claves se añaden, se rotan y se revocan sin reiniciar |
| Caducidad e interruptor | Una entrada puede llevar `expires_at` y `disabled: true` |
| Un archivo dañado | Un archivo que no puede leerse deja las claves como estaban, y el registro lo indica |

### Tokens

Un *JWT* es un token firmado que emite un proveedor de identidad. Con `AUTH_JWT_ISSUER` fijado, el servicio acepta los tokens de ese emisor y comprueba:

- la firma, con uno de los algoritmos de `AUTH_JWT_ALGORITHMS` (`RS256`, `PS256`, `ES256`, `EdDSA` por defecto), frente a las claves públicas del emisor, tomadas de `AUTH_JWT_JWKS_URL` o de `AUTH_JWT_PUBLIC_KEY_FILE`;
- el emisor (`iss`) y la audiencia (`aud`, `AUTH_JWT_AUDIENCE`);
- la caducidad (`exp`) y el inicio de validez (`nbf`), con un minuto de tolerancia para los relojes;
- que las afirmaciones `sub` y `exp` estén presentes.

Los ámbitos proceden de la afirmación que indica `AUTH_JWT_SCOPE_CLAIM` (`scope`), como lista o como texto separado por espacios.

## Ámbitos

| Ámbito | Permite |
|---|---|
| `translations:read` | Leer las traducciones propias y sus resultados, las rutas y los idiomas |
| `translations:write` | Pedir y cancelar traducciones, y traducir textos cortos al momento |
| `translations:read_all` | Leer las traducciones de todos los solicitantes, también las pedidas mediante órdenes |
| `operations:read` | Leer la cola, las métricas y la capacidad del motor |

Una credencial sin el ámbito de una ruta recibe `403 insufficient_scope`, y `detail` indica el ámbito. Una ruta que olvidó indicar su ámbito queda cerrada, no abierta.

## Quién ve qué

Cada solicitud pertenece a la identidad que la pidió: `key:<id>` para una clave de servicio, `token:<sub>` para un token y `order` para las solicitudes que llegaron como órdenes por el bus de mensajes.

- Un solicitante ve, enumera, lee y cancela solo sus propias solicitudes.
- Una solicitud de otro solicitante responde `404`, como si no existiera, para que nadie averigüe lo que existe preguntando.
- Con `translations:read_all`, un solicitante ve todas las solicitudes, incluidas las de las órdenes.
- Un `request.uuid` ya usado por otro solicitante responde `409 request_uuid_taken`.

## Límites de peticiones

Cada identidad puede hacer `RATE_LIMIT_PER_MINUTE` peticiones por minuto (600 por defecto). Las llamadas sin credencial, como las rutas de estado de salud, se cuentan por dirección. Por encima del límite, la API responde `429 rate_limited`.

Con `TRUST_PROXY=true`, la dirección del cliente se lee de las cabeceras que añade un proxy inverso. Actívelo solo cuando la API esté detrás de un proxy que usted controle; de lo contrario, quienes llaman podrían falsificar su dirección.

## Qué se comprueba en la entrada

| Comprobación | Respuesta cuando falla |
|---|---|
| Todo cuerpo, ruta y consulta se valida frente a su esquema; se rechazan los campos que no están en el contrato | `400 invalid_request`, con el primer problema en `detail` |
| Códigos de idioma: dos o tres letras, con una región opcional | `400 invalid_request` |
| `request.reference` de como máximo 200 caracteres; `request.uuid` un uuid | `400 invalid_request` |
| Segmentos: milisegundos enteros y no negativos, `end_ms` no anterior a `start_ms` | `400 invalid_request` |
| Tamaño del contenido: idiomas de destino, fragmentos, caracteres | `422 content_too_large` |
| Tamaño del cuerpo: como máximo `BODY_LIMIT_BYTES` (16 MiB) | `413` |

La referencia se devuelve sin cambios en cada respuesta y en cada evento: no ponga en ella secretos ni datos personales.

Los errores se escriben como `application/problem+json` con un `code` estable. Nunca llevan una traza de la pila ni datos internos; un error inesperado responde `500 internal_error` y se escribe en el registro.

## Respuestas

Todas las respuestas de la API llevan:

| Cabecera | Valor | Por qué |
|---|---|---|
| `cache-control` | `no-store` | Nada intermedio guarda una copia de una traducción |
| `x-content-type-options` | `nosniff` | Una respuesta nunca se interpreta como algo que no es |
| `referrer-policy` | `no-referrer` | Ninguna dirección se filtra a otro sitio |
| `content-security-policy` | `default-src 'none'; frame-ancestors 'none'` | Una respuesta no puede cargar nada ni mostrarse dentro de un marco |

Los navegadores solo pueden llamar a la API desde los orígenes enumerados en `CORS_ORIGINS`; por defecto, ninguno.

## Qué se conserva

| Dato | Se conserva |
|---|---|
| El contenido de una solicitud | Solo mientras la solicitud está abierta; se borra cuando la solicitud termina |
| Los resultados | `RESULT_RETENTION_HOURS` después de terminar cada idioma (siete días por defecto), o hasta una cancelación |
| La solicitud sin su contenido | `RETENTION_REQUEST_DAYS` después de terminar (30 días) |
| El registro de auditoría: quién pidió o canceló qué traducción, y cada llamada rechazada | `RETENTION_AUDIT_DAYS` (365 días) |
| El registro de las llamadas al motor: duración y resultado, no el contenido | `RETENTION_OUTBOUND_CALL_DAYS` (30 días) |

`POST /v1/translate` no guarda nada.

## Red

| Pieza | Escucha | Quién debe llegar a ella |
|---|---|---|
| `api` | Puerto 3000 (`APP_PORT`) | Los clientes, a través de su proxy inverso o su ingress, con HTTPS |
| `worker`, `subscriber`, `publisher` | Nada | Nadie |
| Motor | Puerto 8091 (`ENGINE_PORT`), `engine/v1` | Solo la API y los workers |
| PostgreSQL | Su puerto | Todos los procesos del plano de control y la migración |
| RabbitMQ | Su puerto | El `subscriber` y el `publisher` |

El motor no tiene puerto público. Todas las rutas de `engine/v1`, salvo su ruta de estado de salud, necesitan el token compartido con el plano de control (`ENGINE_TOKEN_FILE` o `ENGINE_TOKEN`, de al menos 32 caracteres), que se compara en tiempo constante.

En el archivo de Compose, solo la API publica un puerto en la máquina. En Kubernetes, tres políticas de red imponen la tabla: la API recibe tráfico de su namespace y del namespace `ingress`, el motor solo de la API y de los workers, y el `worker`, el `subscriber` y el `publisher` de nadie.

Todos los contenedores se ejecutan con un usuario que no es root, con un sistema de archivos raíz de solo lectura, sin capacidades de Linux y sin forma de obtener privilegios.

En el bus de mensajes, el servicio debe tener su propio usuario, autorizado a publicar solo en su espacio de nombres y a leer solo sus propias colas. Use `amqps`.
