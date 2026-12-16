---
title: Eventos
summary: Todas las órdenes que acepta el servicio y todos los eventos que publica en el bus de mensajes, con su clave de enrutamiento, cuándo se envían, sus campos y un ejemplo.
order: 30
---

El servicio acepta dos órdenes y publica seis eventos en el exchange de tipo topic `EVENT_EXCHANGE` (`events` por defecto). El [documento AsyncAPI](asset:api/asyncapi.yaml) es el contrato. [Eventos y órdenes](page:guides/events-and-orders) explica cómo usarlos.

## Reglas comunes

| Tema | Regla |
|---|---|
| Clave de enrutamiento | `<EVENT_NAMESPACE>.<name>`, `translation.<name>` por defecto. La propiedad AMQP `type` contiene el mismo valor |
| Sobre | Todo mensaje empieza con `uuid`, el identificador del mensaje, y `fired_at`, cuándo ocurrió, según el reloj de la base de datos (el instante de la transacción que hizo el cambio), en ISO 8601 UTC con milisegundos; es la clave para ordenar los eventos |
| Nombres | Campos en snake_case; todo identificador que es un uuid se llama `uuid` |
| La solicitud | Las órdenes llevan `request` con `uuid`, `reference` y `priority`. Los eventos llevan `request` con `uuid` y, cuando la había, `reference`, y nada más de la solicitud |
| Tamaño | Ningún mensaje supera `EVENT_MAX_BYTES` (1 MiB por defecto) como JSON en UTF-8 |
| Orden | No hay un orden pactado entre los mensajes |
| Entrega | Los eventos se escriben en una bandeja de salida en la misma transacción que su cambio y se envían después: un evento existe si y solo si se guardó su cambio |
| Propiedades | Los eventos se envían como mensajes persistentes, con `content_type` `application/json`, `message_id` igual a `uuid` y una cabecera `type` |
| Firma | Opcional, en las cabeceras `x-signature-key` y `x-signature` |

| Mensaje | Tipo | Clave de enrutamiento |
|---|---|---|
| `translate_content` | Orden | `translation.translate_content` |
| `cancel_translation` | Orden | `translation.cancel_translation` |
| `translation_started` | Evento | `translation.translation_started` |
| `translation_completed` | Evento | `translation.translation_completed` |
| `translation_failed` | Evento | `translation.translation_failed` |
| `translation_request_completed` | Evento | `translation.translation_request_completed` |
| `translation_canceled` | Evento | `translation.translation_canceled` |
| `notification_generated` | Evento | `translation.notification_generated` |

## Cabeceras opcionales

Todo mensaje, orden o evento, puede llevar dos cabeceras AMQP con su firma. Solo están presentes cuando el emisor firma sus mensajes: este servicio lo hace cuando `EVENT_SIGNING_KEY_FILE` está definida.

| Cabecera | Tipo | Significado |
|---|---|---|
| `x-signature-key` | 32 caracteres hexadecimales | Huella de la clave de firma: los primeros 16 bytes del SHA-256 de su clave pública en bruto |
| `x-signature` | Texto en base64url | Firma Ed25519 sobre el JSON canónico (claves ordenadas, sin espacios) de `{"message_id", "payload", "type"}`: el `message_id` de AMQP, el cuerpo completo y el `type` de AMQP |

```json
{
  "x-signature-key": "a8d36fd8040a341c152ad0cc1e4657c0",
  "x-signature": "Wm9tZS1leGFtcGxlLXNpZ25hdHVyZS1vZi02NC1ieXRlcy1pbi1iYXNlNjR1cmwtZm9ybWF0LWZvci1kb2NzLW9ubHk"
}
```

El servicio comprueba las cabeceras de las órdenes que recibe según indique `EVENT_SIGNATURE_CHECK`; quien consume sus eventos las comprueba con su clave pública. Ningún campo de estos mensajes va sellado. [Seguridad](page:concepts/security) explica las firmas y los campos sellados que usan otros servicios.

## Órdenes

El `subscriber` lee las dos órdenes de `ORDER_QUEUE` (`translation.orders`), enlazada con una clave de enrutamiento exacta por orden. Quien envía una orden fija la propiedad AMQP `type` con su clave de enrutamiento.

### `translate_content`

Pide traducir textos, segmentos o un documento. Su cuerpo es el de `POST /v1/translations` más el sobre.

| Campo | Obligatorio | Significado |
|---|---|---|
| `uuid`, `fired_at` | Sí | El sobre |
| `request.uuid` | Sí | Su uuid para la solicitud. Uno repetido no crea trabajo nuevo |
| `request.reference` | No | Texto libre suyo, de como máximo 200 caracteres |
| `request.priority` | No | `high`, `normal` (valor predeterminado) o `low` |
| `source_language` | Sí | El idioma principal |
| `target_languages` | Sí | Al menos uno |
| `content` | Sí | `texts`, `segments` o `document`; véase [Tipos de contenido](page:concepts/content-kinds) |

Qué ocurre: la solicitud se guarda y su plan se pone en cola. Un contenido que supera los límites hace fallar la solicitud de inmediato con `translation_failed`. Una orden que no cumple su esquema se confirma y se registra, sin reintentarla nunca. Un campo que el esquema no tiene, en cualquier nivel, se ignora, para que un emisor pueda añadir campos antes de que este servicio los lea. Lo mismo ocurre con una orden cuya firma no supera las comprobaciones de `EVENT_SIGNATURE_CHECK`, y ningún evento la responde.

```json
{
  "uuid": "29a09220-05f3-44a7-97a3-742f71698fd9",
  "fired_at": "2026-12-11T10:00:01.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "page-100004", "priority": "low" },
  "source_language": "es",
  "target_languages": ["pt"],
  "content": { "type": "document", "format": "html", "text": "<h1>Bienvenida</h1><p>Lee la <b>guía</b> antes de empezar.</p>" }
}
```

### `cancel_translation`

Cancela una traducción y borra lo que queda de ella.

| Campo | Obligatorio | Significado |
|---|---|---|
| `uuid`, `fired_at` | Sí | El sobre |
| `request.uuid` | Sí | La solicitud que hay que cancelar |

Una cancelación que llega antes que su solicitud deja una solicitud cancelada, y la solicitud no crea trabajo cuando llega.

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

## Eventos

### `translation_started`

Se envía una vez por solicitud, cuando un worker empieza su primer bloque. Una solicitud sin nada que traducir, porque todos los fragmentos se copiaron o se dejaron tal cual, no tiene bloques y no envía `translation_started`.

| Campo | Significado |
|---|---|
| `translation.source_language` | El idioma principal |
| `translation.target_languages` | Todos los idiomas de destino, en orden alfabético |
| `translation.kind` | `texts`, `segments` o `document` |
| `translation.units` | Fragmentos de texto que hay que traducir |

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:01.400Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "translation": { "source_language": "es", "target_languages": ["en", "fr"], "kind": "segments", "units": 2 }
}
```

### `translation_completed`

Se envía para cada idioma de destino una vez terminado, con todo su contenido traducido, en un evento o en varias partes ordenadas.

| Campo | Significado |
|---|---|
| `target.language` | El idioma de destino |
| `target.routes` | Las rutas usadas: `source`, `model` y `score` |
| `target.copied` | Fragmentos que ya estaban en el idioma de destino |
| `target.untranslated` | Fragmentos en un idioma sin ruta, dejados tal como estaban |
| `target.review` | Fragmentos que quedaron sin traducir, para revisar: `[{index, reason}]`, `reason` `broken`; vacío cuando se tradujo todo |
| `target.item_count` | Elementos del contenido completo; 1 en un documento |
| `target.sha256` | Huella del contenido completo; véase [Leer el resultado](page:guides/read-the-result) |
| `target.bytes` | Tamaño de lo que cubre la huella |
| `target.part` | `index`, desde 0, y `count`. Un contenido que cabe en un evento tiene `{ "index": 0, "count": 1 }` |
| `target.content` | Esta parte del contenido: una secuencia de elementos, o de líneas completas de un documento |
| `metrics.duration_ms` | Tiempo transcurrido desde el primer bloque de la solicitud hasta que este idioma ha terminado |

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

### `translation_failed`

Se envía cuando falla un idioma de destino, con `target_language`, o cuando falla la solicitud entera, sin él. Sin `target_language`, es el último evento de la solicitud.

| Campo | Significado |
|---|---|
| `target_language` | El idioma que ha fallado; ausente cuando ha fallado la solicitud entera |
| `failure.reason_code` | `pair_unsupported`, `translation_broken`, `content_too_large`, `content_invalid`, `model_not_resident`, `engine_unavailable`, `retries_exhausted`, o el código del motor cuando rechazó una llamada que dice que no puede volver a funcionar; véase [Errores](page:reference/errors) |
| `failure.message` | Lo que ha ocurrido, en palabras |
| `failure.retryable` | Si volver a pedirla, con un `request.uuid` nuevo, puede funcionar |
| `failure.attempts` | Cuántas veces se intentó el trabajo |

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "content_too_large", "message": "The content has 60000 pieces to translate; at most 50000.", "retryable": false, "attempts": 0 }
}
```

### `translation_request_completed`

Se envía una vez, cuando han terminado todos los idiomas de destino de una solicitud.

| Campo | Significado |
|---|---|
| `status` | `completed` cuando todos los idiomas están hechos, `partially_completed` cuando unos están hechos y otros han fallado, `failed` cuando ninguno está hecho |
| `partial` | `true` exactamente cuando `status` es `partially_completed` |
| `failure` | Solo con `failed`: por qué no se pudo traducir ningún idioma, el código que comparten o `targets_failed` |
| `targets` | Cada idioma con `status`, `done` o `failed`, y el `reason_code` de un fallo |

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:00:04.300Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01" },
  "status": "completed",
  "targets": [{ "language": "en", "status": "done" }, { "language": "it", "status": "failed", "reason_code": "pair_unsupported" }]
}
```

### `translation_canceled`

Se envía una vez aplicada una cancelación, desde la API o mediante la orden `cancel_translation`. Solo lleva `request`.

```json
{
  "uuid": "0f4e8a7b-1c2d-4e5f-9a8b-7c6d5e4f3a2b",
  "fired_at": "2026-12-11T09:03:10.000Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b", "reference": "example-100002" }
}
```

### `notification_generated`

Una alerta operativa, enviada en la misma transacción en la que un trabajo de la cola termina con un fallo.

| Campo | Significado |
|---|---|
| `notification.kind` | `translation_job_failed` |
| `notification.severity` | `error` |
| `notification.details_version` | `1` |
| `notification.details` | `job_type`; `request_uuid`, `target_language` y `block` cuando corresponden; `reason_code`; `attempts` |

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

## Finales de una solicitud

Una solicitud termina exactamente con uno de estos:

| Evento | Significado |
|---|---|
| `translation_request_completed` | Todos los idiomas han terminado; `status` y `partial` indican si están hechos todos, algunos o ninguno |
| `translation_failed` sin `target_language` | Ha fallado la solicitud entera: su plan agotó los intentos, o una orden superaba los límites |
| `translation_canceled` | Se ha cancelado |
