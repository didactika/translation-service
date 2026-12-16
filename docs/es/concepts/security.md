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
- Un `request.uuid` ya usado por otro solicitante responde `409 request_uuid_taken`, también a un solicitante con `translations:read_all`: ver todas las solicitudes no convierte en suya la solicitud de otro.
- Solo el solicitante que pidió una traducción puede cancelarla. `translations:read_all` lee las traducciones de otros, nunca las cancela: `DELETE` responde `404`.

## Límites de peticiones

Cada identidad puede hacer `RATE_LIMIT_PER_MINUTE` peticiones por minuto (600 por defecto), sumando todas las rutas, una vez comprobada su credencial. Las autenticaciones fallidas se cuentan por la dirección de la que llegan, con el mismo límite; una dirección que lo supera recibe `429` antes de comprobar ninguna credencial, así que probar claves no cuesta nada al servicio. Las rutas de estado de salud son públicas y nunca cuentan, para que una sonda nunca reciba un `429`. Por encima del límite, la API responde `429 rate_limited`. Una clave de servicio deja de funcionar en su `expires_at`, aunque esté recordada.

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
| El registro de las llamadas al motor: duración y resultado, no el contenido | `RETENTION_ENGINE_CALL_DAYS` (30 días) |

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

En el bus de mensajes, el servicio debe tener su propio usuario, autorizado a publicar solo en su espacio de nombres y a leer solo sus propias colas. Use `amqps`. La sección siguiente indica los permisos.

## Seguridad de los mensajes

Las órdenes y los eventos viajan por el bus de mensajes. Quien pueda publicar en el exchange podría enviar una orden en nombre de otro sistema, y quien pueda leer el tráfico o una cola podría leer lo que lleva un mensaje. Cuatro capas se ocupan de ello. Todas son opcionales y están desactivadas por defecto, y cada una se activa por sí sola, de modo que pueden adoptarse sistema a sistema.

| Capa | Protege frente a | Cómo se activa |
|---|---|---|
| TLS hacia el broker | Alguien en la red que lea o cambie los mensajes entre un proceso y el broker | `RABBITMQ_URL=amqps://…`, y `NODE_EXTRA_CA_CERTS` cuando el certificado del broker procede de una autoridad de certificación privada |
| Firmas | Un mensaje falsificado o modificado por alguien que puede publicar en el exchange o llegar al broker; un sistema que envía un tipo de mensaje que no le corresponde | `EVENT_SIGNING_KEY_FILE` en el emisor; `EVENT_SIGNATURE_CHECK` y `EVENT_TRUSTED_KEYS_FILE` en el receptor |
| Campos sellados | Que cualquiera distinto del receptor lea un campo sensible: otros consumidores, los administradores del broker, sus registros y sus copias guardadas | `EVENT_RECIPIENT_KEYS_FILE` en el emisor; `EVENT_ENCRYPTION_KEY_FILE` en el receptor |
| Campos rechazados en claro | Un emisor que olvidó sellar un campo que el receptor espera sellado | `EVENT_ENCRYPTION_CHECK=require` en el receptor |

TLS protege los mensajes solo durante el trayecto. Las firmas y los campos sellados permanecen con el mensaje, también dentro del broker y de sus colas.

### Firmas

Una *firma* demuestra quién escribió un mensaje y que nadie lo ha cambiado. El servicio usa *Ed25519*: el emisor guarda una clave privada y entrega a cada receptor la clave pública correspondiente. La firma abarca el tipo del mensaje, que es su clave de enrutamiento, su identificador de mensaje y su cuerpo completo, escrito como JSON canónico (claves ordenadas, sin espacios). Cualquier cambio en el cuerpo la invalida, y un cuerpo firmado no puede reutilizarse con otro tipo.

Cuando `EVENT_SIGNING_KEY_FILE` está definida, el servicio firma cada mensaje que escribe en su bandeja de salida, y el `publisher` envía la firma junto con él en dos cabeceras: `x-signature-key`, la huella de la clave, y `x-signature`. Cada clave de `EVENT_TRUSTED_KEYS_FILE` indica en `types` los tipos de mensaje que puede firmar, de modo que un sistema con una clave válida tampoco puede firmar los mensajes de otro.

| `EVENT_SIGNATURE_CHECK` | Orden sin firmar | Orden firmada con una clave de confianza autorizada para su tipo | Clave desconocida, clave no autorizada para el tipo o firma que no se sostiene |
|---|---|---|---|
| `off` | Se acepta | Se acepta | Se acepta |
| `verify` | Se acepta | Se acepta | Se rechaza |
| `require` | Se rechaza | Se acepta | Se rechaza |

`verify` está pensado para el periodo en que los solicitantes empiezan a firmar; cambie a `require` cuando todos lo hagan.

### Campos sellados

Un campo sellado solo puede leerlo su receptor: es un texto con la forma `sealed:v1:<fingerprint>:<data>`, cifrado con una clave acordada mediante *X25519*, derivada con *HKDF-SHA256* y usada con *AES-256-GCM*, y vinculado al tipo del mensaje y a la ruta del campo. Otros servicios lo usan para campos que dan acceso, como la dirección de un archivo.

Las órdenes y los eventos de este servicio no llevan ningún campo que deba sellarse: el contenido que se traduce viaja protegido por TLS y por la firma. Las variables existen porque todos los servicios comparten el mismo mecanismo. Un campo que llegue sellado de todos modos se abre con `EVENT_ENCRYPTION_KEY_FILE` y, si ninguna de sus claves lo abre, la orden se rechaza.

### Claves y rotación

Cada clave se identifica por su *huella*: los primeros 16 bytes del SHA-256 de su clave pública en bruto, escritos como 32 caracteres hexadecimales. Un receptor busca la clave de un mensaje por esa huella, así que varias claves pueden ser válidas a la vez y una clave se rota sin detener el tráfico. Los archivos solo se leen cuando arranca un proceso: después de cambiar uno, reinicie los procesos que lo leen.

| Clave | Cómo rotarla |
|---|---|
| La clave de firma de este servicio | Añada la nueva clave pública al `EVENT_TRUSTED_KEYS_FILE` de cada consumidor, junto a la anterior, y reinícielos. Después apunte `EVENT_SIGNING_KEY_FILE` a la nueva clave privada y reinicie `api`, `worker` y `subscriber`. Retire la clave pública anterior cuando la bandeja de salida ya no contenga ningún mensaje firmado con ella |
| La clave de cifrado de este servicio | Añada la nueva clave privada a `EVENT_ENCRYPTION_KEY_FILE`, junto a la anterior, y reinicie los procesos. Después sustituya la clave pública de `translation` en el `EVENT_RECIPIENT_KEYS_FILE` de los demás servicios y reinícielos. Retire la clave privada anterior cuando no quede en las colas ningún mensaje sellado con ella |
| La clave de un solicitante | El solicitante sigue la primera fila; este servicio incluye su nueva clave pública junto a la anterior en `EVENT_TRUSTED_KEYS_FILE` |

[Eventos y órdenes](page:guides/events-and-orders) muestra cómo crear las claves y dónde va cada parte.

### Un mensaje rechazado

Un mensaje que no supera alguna de estas comprobaciones se confirma, se escribe en el registro del `subscriber` como advertencia con su tipo, su identificador y el motivo, y nunca se reintenta: volver a intentarlo no lo haría fiable. No pasa a la cola `ORDER_DEAD_LETTER_QUEUE`, y el servicio no guarda ni publica nada por él, así que el solicitante de un `translate_content` rechazado no recibe ningún evento. [Resolución de problemas](page:guides/troubleshooting) enumera cada motivo y qué revisar.

### Usuarios en RabbitMQ

Dé a cada servicio su propio usuario en el broker, nunca uno compartido, con permisos limitados a lo que usa:

| Permiso | Qué necesita el servicio |
|---|---|
| Configurar (configure) | El exchange `EVENT_EXCHANGE` y sus propias colas, `ORDER_QUEUE`, `ORDER_RETRY_QUEUE` y `ORDER_DEAD_LETTER_QUEUE`: el `publisher` y el `subscriber` los declaran al arrancar |
| Escribir (write) | El exchange, para publicar sus eventos, y sus propias colas, para mover una orden a `ORDER_RETRY_QUEUE` o `ORDER_DEAD_LETTER_QUEUE` |
| Leer (read) | Sus propias colas, y el exchange, para vincularle la cola de órdenes |
| Permisos de topic sobre el exchange | Publicar solo claves de enrutamiento de su espacio de nombres, `translation.*`, y vincularse solo a ellas |

Por ejemplo, con los nombres predeterminados:

```bash
rabbitmqctl add_user translation '<password>'
rabbitmqctl set_permissions -p <vhost> translation '^(events|translation\.orders.*)$' '^(events|translation\.orders.*)$' '^(events|translation\.orders.*)$'
rabbitmqctl set_topic_permissions -p <vhost> translation events '^translation\.' '^translation\.'
```

Un solicitante necesita, a su vez, permiso para publicar las claves de enrutamiento de las órdenes que envía, como `translation.translate_content`. Los permisos del broker limitan quién puede publicar; las firmas demuestran quién lo hizo, incluso cuando un usuario tiene más derechos de los que debería.
