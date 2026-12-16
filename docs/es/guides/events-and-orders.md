---
title: Eventos y órdenes
summary: Cómo pedir traducciones a través del bus de mensajes y recibir los resultados como eventos, con las claves de enrutamiento, un ejemplo completo de cada mensaje, cómo llegan en partes los contenidos grandes y las reglas sobre el orden.
order: 70
---

Además de su API HTTP, el servicio se comunica a través de un bus de mensajes RabbitMQ. Una aplicación puede enviarle *órdenes* (mensajes que le piden que haga algo) y escuchar sus *eventos* (mensajes que informan de lo que ha ocurrido). El evento de cada idioma terminado lleva todo el contenido traducido, así que una aplicación que escucha nunca necesita llamar a la API.

[Referencia de eventos](page:reference/events) enumera todos los campos de todos los mensajes; el [documento AsyncAPI](asset:api/asyncapi.yaml) es el contrato.

## Qué necesita

| Qué | Dónde |
|---|---|
| Un broker de mensajes RabbitMQ | `RABBITMQ_URL` del `subscriber` y del `publisher`. Use `amqps` |
| Los eventos activados | `EVENTS_ENABLED=true` en la API, el `worker` y el `subscriber` |
| El `subscriber` en marcha | Lee las órdenes. No hace falta si solo escucha eventos |
| El `publisher` en marcha | Envía los eventos |
| El exchange | `EVENT_EXCHANGE`, un exchange de tipo topic, `events` por defecto |
| El espacio de nombres | `EVENT_NAMESPACE`, `translation` por defecto: la primera parte de cada clave de enrutamiento |

Con Docker Compose, el perfil `events` arranca el broker, el `subscriber` y el `publisher`; véase [Instalación](page:getting-started/installation).

## Claves de enrutamiento

Cada mensaje viaja por el exchange con la clave de enrutamiento `<EVENT_NAMESPACE>.<name>`, y su propiedad AMQP `type` contiene el mismo valor. Con los valores predeterminados:

| Clave de enrutamiento | Tipo | Lo envía | Cuándo |
|---|---|---|---|
| `translation.translate_content` | Orden | Usted | Quiere traducir textos, segmentos o un documento |
| `translation.cancel_translation` | Orden | Usted | Ya no quiere una traducción, o quiere borrar lo que queda de ella |
| `translation.translation_started` | Evento | El servicio | Ha empezado el primer bloque de una solicitud |
| `translation.translation_completed` | Evento | El servicio | Un idioma de destino ha terminado; lleva todo su contenido, en partes ordenadas cuando hace falta |
| `translation.translation_failed` | Evento | El servicio | Ha fallado un idioma de destino (con `target_language`) o la solicitud entera (sin él) |
| `translation.translation_request_completed` | Evento | El servicio | Han terminado todos los idiomas de destino de una solicitud |
| `translation.translation_canceled` | Evento | El servicio | Se ha aplicado una cancelación |
| `translation.notification_generated` | Evento | El servicio | Un trabajo en segundo plano ha terminado con un fallo; está destinado a los operadores |

Todos los mensajes son JSON. Empiezan con `uuid`, el identificador del mensaje, y `fired_at`, cuándo ocurrió, en ISO 8601 UTC con milisegundos, seguidos de objetos en snake_case. Cada evento identifica su solicitud con `request.uuid` y, cuando la había, `request.reference`, y con nada más de la solicitud.

## Pedir una traducción

Publique en el exchange `events`, con la clave de enrutamiento `translation.translate_content` y la propiedad AMQP `type` con ese mismo valor:

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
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

El cuerpo es el de `POST /v1/translations` con el sobre `uuid` y `fired_at`. Hay dos diferencias:

- `request.uuid` es obligatorio: es la forma de reconocer los eventos que responden a su orden.
- El contenido que supera los límites del servicio no se rechaza: la solicitud se guarda como `failed` y se publica `translation_failed` sin `target_language`, con `content_too_large`, porque usted está esperando un evento.

Las solicitudes que llegan como órdenes pertenecen a la identidad `order`. A través de la API solo pueden leerse con el ámbito `translations:read_all`.

### Qué hace el `subscriber` con una orden

| Situación | Qué ocurre |
|---|---|
| La orden es válida | La solicitud se guarda y su plan se pone en cola, como a través de la API. Un `request.uuid` que ya existe no crea trabajo nuevo |
| El mismo mensaje se entrega dos veces | Se registra en una bandeja de entrada al llegar, y una entrega repetida no hace nada dos veces |
| La orden no cumple su esquema | Se confirma y se registra, sin reintentarla nunca: volvería a fallar de la misma forma |
| Su firma o un campo sellado no supera las comprobaciones | Se confirma y se registra como rechazada, con el motivo, sin reintentarla nunca, y ningún evento la responde. Véase la sección sobre cómo firmar y comprobar los mensajes, más abajo |
| La orden no puede guardarse, por ejemplo porque la base de datos no responde | Va a la cola `ORDER_RETRY_QUEUE` (`<ORDER_QUEUE>.retry` por defecto) y vuelve al cabo de `ORDER_RETRY_DELAY_MS` (10 segundos). Tras `ORDER_MAX_ATTEMPTS` intentos (5) va a `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) |

El `subscriber` lee de `ORDER_QUEUE` (`translation.orders` por defecto), enlazada al exchange con una clave de enrutamiento exacta por orden, y toma hasta `ORDER_PREFETCH` órdenes a la vez (16).

## Cancelar

Publique `translation.cancel_translation`:

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

Hace lo mismo que `DELETE /v1/translations/{uuid}`: se cancelan los idiomas abiertos, se borran el contenido y los resultados, y se publica `translation_canceled`; una traducción que ya ha terminado se deja como está. Si la cancelación llega antes que la orden que pide la solicitud, el servicio guarda una solicitud cancelada con ese `uuid`, publica `translation_canceled`, y el `translate_content` posterior no crea trabajo.

## Escuchar los eventos

Declare una cola propia y enlácela al exchange con las claves de enrutamiento que le interesen. Para un solicitante, estas cuatro informan de todos los finales:

```text
translation.translation_completed
translation.translation_failed
translation.translation_request_completed
translation.translation_canceled
```

### Los eventos de una solicitud

Una solicitud al inglés y al francés que se completa publica:

1. `translation_started`, una vez, cuando empieza su primer bloque;
2. `translation_completed` para cada idioma, a medida que termina cada uno, en un evento o en varias partes;
3. `translation_request_completed`, una vez, cuando todos los idiomas han terminado.

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:01.400Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "translation": { "source_language": "es", "target_languages": ["en", "fr"], "kind": "segments", "units": 2 }
}
```

```json
{
  "uuid": "f56d97bc-0591-4537-9900-492e0a90eb85",
  "fired_at": "2026-12-11T09:00:04.210Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "target": {
    "language": "en",
    "routes": [{ "source": "es", "model": "from_romance", "score": null }],
    "copied": 1,
    "untranslated": 0,
    "review": [],
    "item_count": 2,
    "sha256": "91aba74923a6ef5c5c6c4d173cf5ea13d4963a26624b8de4bb006a99bf7bb59e",
    "bytes": 164,
    "part": { "index": 0, "count": 1 },
    "content": {
      "type": "segments",
      "items": [
        { "start_ms": 1200, "end_ms": 4380, "text": "Welcome to the first session of the course." },
        { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list." }
      ]
    }
  },
  "metrics": { "duration_ms": 2810 }
}
```

`metrics.duration_ms` es el tiempo transcurrido desde el primer bloque de la solicitud hasta que este idioma ha terminado.

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:00:05.010Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "status": "completed",
  "partial": false,
  "targets": [{ "language": "en", "status": "done" }, { "language": "fr", "status": "done" }]
}
```

Un idioma que ha fallado aparece en `targets` con su motivo, por ejemplo `{ "language": "it", "status": "failed", "reason_code": "pair_unsupported" }`. La solicitud es `completed` cuando todos los idiomas están hechos, `partially_completed` (con `partial: true`) cuando unos están hechos y otros han fallado, y `failed`, con un `failure`, cuando no está hecho ninguno.

### Un idioma que falla

En un motor sin ruta del español al italiano, una solicitud al italiano publica:

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:01.300Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "target_language": "it",
  "failure": { "reason_code": "pair_unsupported", "message": "No route translates es into it.", "retryable": false, "attempts": 1 }
}
```

Con `target_language`, solo ha fallado ese idioma y los demás continúan. Sin él, ha fallado la solicitud entera y este es su último evento:

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "content_too_large", "message": "The content has 60000 pieces to translate; at most 50000.", "retryable": false, "attempts": 0 }
}
```

## Un contenido en varias partes

Ningún mensaje supera `EVENT_MAX_BYTES` (1 MiB por defecto), medido como JSON en UTF-8. Cuando el contenido de un idioma no cabe en un evento, se publica como varios eventos `translation_completed` de ese idioma, sus partes ordenadas. Cada parte lleva:

- `part.index`, desde 0, y `part.count`;
- la huella del contenido completo, `sha256`, y su tamaño, `bytes`;
- su propia secuencia de elementos, o de líneas completas de un documento; una línea demasiado larga para un evento se corta por dentro.

```json
{
  "uuid": "c1e2f6f3-dd7d-4f0f-b0aa-25172d323c81",
  "fired_at": "2026-12-11T10:00:41.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "page-100004" },
  "target": {
    "language": "pt",
    "routes": [{ "source": "es", "model": "to_romance", "score": null }],
    "copied": 0,
    "untranslated": 0,
    "review": [],
    "item_count": 1,
    "sha256": "4c15577f5ef2946bc81eed0e0cab522a0a25d6d83a8d693b53cb39a221c7904e",
    "bytes": 2411530,
    "part": { "index": 1, "count": 2 },
    "content": { "type": "document", "format": "html", "text": "<p>Leia o <b>guia</b> antes de começar.</p>" }
  },
  "metrics": { "duration_ms": 40100 }
}
```

Para reconstruir el contenido:

1. Reúna los eventos del idioma hasta tener `part.count`.
2. Ordénelos por `part.index`.
3. Una los `items` de las partes en ese orden, o el `text` de un documento.
4. Calcule la huella como se describe en [Leer el resultado](page:guides/read-the-result) y compárela con `sha256`.

## Orden y repetición

- **No hay un orden pactado entre los mensajes.** Los eventos pueden llegar en un orden distinto del orden en que ocurrieron. Mantenga el estado de cada solicitud por `request.uuid` y el de cada idioma por `target.language`, y acepte las partes de un idioma en cualquier orden.
- **Un final por solicitud.** Una solicitud termina exactamente con uno de estos eventos: `translation_request_completed`, `translation_failed` sin `target_language` o `translation_canceled`. Después de un `translation_request_completed`, espere hasta tener todas las partes de cada idioma que figure como `done`.
- **Órdenes en cualquier orden.** Una cancelación que llega antes que su solicitud deja la solicitud cancelada.
- **Repetición.** Un evento puede entregarse más de una vez. Su `uuid` lo identifica: descarte el que ya haya tratado. Una orden repetida no crea trabajo nuevo.
- **Un evento existe si y solo si se guardó su cambio.** Los eventos se escriben en una bandeja de salida en la misma transacción que el cambio, y el `publisher` los envía después. Si el broker no está disponible, esperan en la bandeja de salida.

El `publisher` lee la bandeja de salida cada `PUBLISH_INTERVAL_MS` (2 segundos) y envía hasta `PUBLISH_BATCH_SIZE` eventos cada vez (100). Cada evento se envía como un mensaje persistente con el tipo de contenido `application/json`, la propiedad `message-id` con su `uuid` y una cabecera `type` con su clave de enrutamiento; cuando el servicio firma, también las cabeceras `x-signature-key` y `x-signature`.

## Alertas para los operadores

`notification_generated` informa de que un trabajo en segundo plano ha terminado con un fallo:

```json
{
  "uuid": "9a76b421-bd29-4f66-bc8a-821005a36844",
  "fired_at": "2026-12-11T09:12:44.010Z",
  "notification": {
    "kind": "translation_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSLATION_BLOCK", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "target_language": "en", "block": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

Diríjalo a quien opere el servicio. Véase [Operación](page:guides/operations).

## Firmar y comprobar los mensajes

Firmar los mensajes es opcional y está desactivado por defecto. [Seguridad](page:concepts/security) explica de qué protege cada capa; esta sección muestra cómo activarlas. Los mensajes de este servicio no llevan ningún campo que deba sellarse, así que aquí el trabajo consiste en firmar lo que publica el servicio y comprobar las órdenes que recibe.

Cada servicio que participa tiene dos pares de claves:

| Par de claves | La clave privada, que guarda el servicio | La clave pública, que se entrega a los demás |
|---|---|---|
| Firma, Ed25519 | `EVENT_SIGNING_KEY_FILE`: firma lo que publica el servicio | `EVENT_TRUSTED_KEYS_FILE` de los servicios que reciben sus mensajes |
| Cifrado, X25519 | `EVENT_ENCRYPTION_KEY_FILE`: abre los campos sellados para el servicio | `EVENT_RECIPIENT_KEYS_FILE` de los servicios que sellan campos para él |

### Paso a paso

1. Cree las claves del servicio. El comando no escribe nada en ningún sitio; solo imprime. `--namespace` es el `EVENT_NAMESPACE` del servicio.

   ```bash
   docker run --rm ghcr.io/didactika/translation-service:1.0.0 node dist/main.keys.js --event-keys --namespace translation
   ```

   Fuera de la imagen, desde una copia compilada, ejecute `node dist/main.keys.js --event-keys --namespace translation`. Imprime cuatro partes:

   ```text
   EVENT_SIGNING_KEY_FILE of translation (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VwBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_TRUSTED_KEYS_FILE of the services that take its messages (fingerprint 5e0b7a92…):
   {
     "name": "translation",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA…\n-----END PUBLIC KEY-----\n",
     "types": ["translation.*"]
   }

   EVENT_ENCRYPTION_KEY_FILE of translation (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VuBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_RECIPIENT_KEYS_FILE of the services that seal fields for it (fingerprint c4d81f36…):
   {
     "namespace": "translation",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEA…\n-----END PUBLIC KEY-----\n"
   }
   ```

2. Coloque cada parte en su sitio:

   | Parte impresa | Dónde va |
   |---|---|
   | La clave privada de firma | Un archivo propio procedente de un secreto de la plataforma, como `/run/secrets/translation-service/event-signing.pem`. `EVENT_SIGNING_KEY_FILE` apunta a él en `api`, `worker` y `subscriber` |
   | La entrada para `EVENT_TRUSTED_KEYS_FILE` | La lista `keys` del archivo de claves de confianza de cada servicio que consume los eventos de este servicio |
   | La clave privada de cifrado | Otro archivo procedente de un secreto, como `/run/secrets/translation-service/event-encryption.pem`, para `EVENT_ENCRYPTION_KEY_FILE`. Este servicio no espera ningún campo sellado, así que puede dejarlo para cuando exista alguno |
   | La entrada para `EVENT_RECIPIENT_KEYS_FILE` | El archivo de claves de destinatarios de los servicios que sellarían campos para este. Consérvela para cuando exista alguno |

3. Cada solicitante crea sus propias claves con su propio espacio de nombres y le entrega la entrada de su clave de firma. Añádala al `EVENT_TRUSTED_KEYS_FILE` de este servicio y cambie su `types`: la entrada impresa permite a la clave firmar los tipos de su propio espacio de nombres, lo que sirve para los eventos que publica el solicitante, pero las órdenes que envía aquí llevan el espacio de nombres de este servicio. Enumere las órdenes que puede enviar:

   ```json
   {
     "keys": [
       {
         "name": "example-requester",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAq3Vx…\n-----END PUBLIC KEY-----\n",
         "types": ["translation.translate_content", "translation.cancel_translation"]
       },
       {
         "name": "archive",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA9kLm…\n-----END PUBLIC KEY-----\n",
         "types": ["translation.cancel_translation"]
       }
     ]
   }
   ```

   Un archivo de claves de destinatarios, en un servicio que sella campos para otros, tiene esta forma:

   ```json
   {
     "keys": [
       { "namespace": "translation", "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAf2Hc…\n-----END PUBLIC KEY-----\n" }
     ]
   }
   ```

4. Defina las variables y reinicie `api`, `worker` y `subscriber`. Empiece comprobando las firmas sin rechazar las órdenes sin firmar:

   ```bash
   EVENT_SIGNING_KEY_FILE=/run/secrets/translation-service/event-signing.pem
   EVENT_SIGNATURE_CHECK=verify
   EVENT_TRUSTED_KEYS_FILE=/run/secrets/translation-service/event-trusted-keys.json
   ```

5. Lea el registro del `subscriber`: una orden rechazada se registra como `Rejected the message <type> <id>: <reason>`. Cuando todos los solicitantes firmen sus órdenes, asigne `EVENT_SIGNATURE_CHECK=require` y reinicie de nuevo.

Los eventos del servicio llevan ahora las cabeceras `x-signature-key` y `x-signature`; la [Referencia de eventos](page:reference/events) las describe. Para cambiar una clave más adelante, siga la rotación que se explica en [Seguridad](page:concepts/security).

### Firmar sin el código de este servicio

Un solicitante escrito en otro lenguaje firma del siguiente modo:

| Paso | Cómo |
|---|---|
| Firma | Ed25519 sobre el JSON canónico, con las claves ordenadas en todos los niveles y sin espacios, de `{"message_id", "payload", "type"}`: la propiedad AMQP `message_id`, el cuerpo completo y la propiedad AMQP `type`. Envíela en base64url en `x-signature`, y la huella de la clave en `x-signature-key` |
| Huella | Los primeros 16 bytes del SHA-256 de la clave pública en bruto, de 32 bytes, en hexadecimal en minúsculas |

El propio servicio asigna a la propiedad AMQP `message_id` de cada mensaje su `uuid`; hacer lo mismo mantiene ambos valores alineados.

### Ajustes

| Variable | Valor predeterminado | Proceso | Significado |
|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | | `api`, `worker`, `subscriber` | Clave privada Ed25519 que firma lo que publica el servicio |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify` o `require`: cómo se comprueban las firmas de las órdenes |
| `EVENT_TRUSTED_KEYS_FILE` | | `api`, `worker`, `subscriber` | Claves públicas de confianza y los tipos que puede firmar cada una |
| `EVENT_RECIPIENT_KEYS_FILE` | | `api`, `worker`, `subscriber` | Claves públicas de los destinatarios para los que se sellan campos |
| `EVENT_ENCRYPTION_KEY_FILE` | | `api`, `worker`, `subscriber` | Claves privadas X25519 que abren los campos sellados para el servicio |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `require` rechaza una orden en la que llegan en claro campos que se esperan sellados; este servicio no espera ninguno |

Todas las variables se describen en [Variables de entorno](page:reference/environment-variables).
