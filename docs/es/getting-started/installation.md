---
title: Instalación
summary: Qué necesita el servicio, cómo arrancarlo paso a paso con Docker Compose, cómo comprobar que funciona, cómo desplegarlo en Kubernetes y cómo actualizarlo.
order: 20
---

Esta página instala el servicio desde su repositorio. La primera parte usa Docker Compose en una máquina; la segunda usa Kubernetes. Ambas usan los archivos de `etc/` del repositorio.

## Requisitos

| Qué | Por qué | Notas |
|---|---|---|
| Docker con el plugin de Compose | Ejecuta los contenedores | El archivo de Compose es `etc/compose/docker-compose.yaml` |
| Memoria | El motor mantiene en memoria los pesos de sus modelos, además de la memoria de cada traducción que se ejecuta a la vez | El archivo de Compose limita el motor a 8 GB (`TRANSLATION_ENGINE_MEMORY`). Con el modelo predeterminado, el motor planifica 1.5 GB para los pesos y 0.5 GB por cada traducción simultánea. Véase [Bloques y capacidad](page:concepts/blocks-and-capacity) |
| Núcleos de procesador | El motor planifica cuántos bloques traduce a la vez a partir de los núcleos que puede usar | El estudio en el que se basan los valores predeterminados dio a la traducción 8 núcleos. No hace falta tarjeta gráfica |
| PostgreSQL | Guarda las solicitudes, los resultados, la cola y la bandeja de salida | El archivo de Compose arranca PostgreSQL 17. Todo despliegue necesita una base de datos para el servicio |
| RabbitMQ | Transporta las órdenes y los eventos | Solo si se usa el bus de mensajes. El archivo de Compose arranca RabbitMQ 4 con el perfil `events` |
| Acceso a la red al construir la imagen del motor | La construcción descarga de Hugging Face los pesos de los modelos | Una vez construido, el motor nunca descarga nada |
| `openssl` | Crea un token aleatorio para el motor | También sirve cualquier otra forma de escribir 32 bytes aleatorios como texto |

## Las imágenes

| Imagen | Se construye a partir de | Qué contiene |
|---|---|---|
| `ghcr.io/didactika/translation-service:1.0.0` | `Dockerfile`, destino `runtime` | Los cuatro procesos del plano de control y la orden `keys` |
| `ghcr.io/didactika/translation-service:1.0.0-migrate` | `Dockerfile`, destino `migrate` | Las migraciones de la base de datos |
| `ghcr.io/didactika/translation-service-engine:1.0.0` | `engine/Dockerfile`, destino `runtime` | El motor de traducción con los modelos de una elección en su interior |

La imagen del motor se construye con los modelos de una elección. Por defecto, esa elección es OPUS-MT, que traduce entre inglés, español, francés, italiano y portugués. Para construirla con otro modelo, véase [Elegir un modelo](page:guides/choose-a-model).

## Docker Compose

### 1. Preparar la configuración

```bash
cd etc/compose
cp translation-service.env.example translation-service.env
cp engine.env.example engine.env
```

| Archivo | Lo lee | Qué contiene |
|---|---|---|
| `translation-service.env` | `api`, `worker`, `subscriber`, `publisher`, `migrate` | Las variables del plano de control: base de datos, dirección pública, archivo de claves, dirección del motor y archivo de su token, eventos |
| `engine.env` | `engine` | Las variables del motor. El ejemplo solo fija `ENGINE_MEMORY_SHARE=0.8` |

El ejemplo de `translation-service.env` se conecta al contenedor de PostgreSQL con la contraseña `change-me`, desactiva los eventos (`EVENTS_ENABLED=false`) y fija `WORKER_CONCURRENCY=4`. Todas las variables se describen en [Variables de entorno](page:reference/environment-variables).

### 2. Crear el token del motor

```bash
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
```

El plano de control y el motor comparten este token: el motor solo responde a las llamadas que lo llevan. Debe tener al menos 32 caracteres; `openssl rand -hex 32` escribe 64. La carpeta `secrets` se monta en modo de solo lectura en todos los contenedores, en `/run/secrets/translation-service`.

### 3. Crear una clave de servicio

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes translations:read,translations:write,operations:read
```

| Parte | Significado |
|---|---|
| `docker compose run --rm --no-deps` | Ejecuta una vez un contenedor del servicio `api`, sin arrancar la base de datos, y lo elimina después |
| `--entrypoint node api dist/main.keys.js` | Ejecuta la orden `keys` de la imagen en lugar de la API |
| `--id admin` | El nombre de la clave. Pasa a formar parte de la clave e identifica quién hizo cada solicitud |
| `--scopes …` | Lo que la clave puede hacer. Estos tres ámbitos permiten todas las llamadas de esta guía |

La orden imprime dos cosas:

```text
Key (shown once, give it to whoever will use it):
svk_admin.…

Entry for AUTH_KEYS_FILE:
{
  "id": "admin",
  "hash": "$argon2id$…",
  "scopes": ["translations:read", "translations:write", "operations:read"]
}
```

Guarde la clave: no se almacena en ningún sitio y no puede volver a mostrarse. Escriba la entrada en `secrets/keys.json`, dentro de una lista llamada `keys`:

```json
{
  "keys": [
    {
      "id": "admin",
      "hash": "$argon2id$…",
      "scopes": ["translations:read", "translations:write", "operations:read"]
    }
  ]
}
```

El archivo contiene solo la huella de la clave, nunca la clave en sí. [Autenticación](page:guides/authentication) explica cómo añadir, rotar y revocar claves.

### 4. Arrancar

```bash
POSTGRES_PASSWORD=change-me docker compose up -d
```

`POSTGRES_PASSWORD` es la contraseña del contenedor de PostgreSQL; debe coincidir con la contraseña que hay dentro de `DATABASE_URL` en `translation-service.env`. Use su propia contraseña en ambos sitios.

A continuación, Docker Compose:

1. arranca PostgreSQL y espera hasta que responde;
2. ejecuta `migrate` una vez, lo que crea los esquemas y las tablas;
3. arranca `api`, `worker` y `engine` una vez terminada la migración.

La API escucha en el puerto 3000 de la máquina (`TRANSLATION_PORT` lo cambia). El motor no tiene puerto en la máquina.

Para usar el bus de mensajes, fije `EVENTS_ENABLED=true` en `translation-service.env` y añada el perfil `events`, que arranca además RabbitMQ, el `subscriber` y el `publisher`:

```bash
POSTGRES_PASSWORD=change-me docker compose --profile events up -d
```

El contenedor de RabbitMQ usa la contraseña de `RABBITMQ_PASSWORD` (`change-me` por defecto), que debe coincidir con la que hay dentro de `RABBITMQ_URL`.

### 5. Comprobar que funciona

```bash
curl http://localhost:3000/health/ready
```

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Después, pida al motor su capacidad con la clave del paso 3:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

Un `200` con las ranuras y los modelos significa que la clave funciona y que la API llega al motor. El motor empieza a escuchar de inmediato y carga sus modelos en segundo plano; su propia ruta de estado de salud responde `503` hasta que están cargados, y la comprobación de estado de salud de Docker de su imagen concede cinco minutos para ello.

El registro del motor indica lo que ha planificado y cuándo está listo. En una máquina con 8 núcleos, con el límite de memoria del archivo de Compose:

```bash
docker compose logs engine
```

```text
[engine] 8 cores, 8.0 GiB: 2 slots x 4 threads; 8 threads for 8 cores; up to 2.3 GiB, batches of up to 2048 tokens; allocators: MALLOC_ARENA_MAX=2, MKL_DISABLE_FAST_MM=1
[engine] listening on port 8091
[engine] 2 models loaded, 20 routes
```

La primera línea da los núcleos y la memoria que ha encontrado el motor, las ranuras y los hilos que ha planificado, y el lote más grande de sus modelos, en tokens. `GET /v1/operations/engine` da las mismas cifras.

[Primera solicitud](page:getting-started/first-request) continúa a partir de aquí.

## Kubernetes

`etc/kubernetes/base` contiene una base de Kustomize:

| Recurso | Qué es |
|---|---|
| `translation-service-api` | Deployment de la API, 2 réplicas, con su Service en el puerto 80 y un presupuesto de interrupción de pods que mantiene al menos una en marcha |
| `translation-service-worker` | Deployment del `worker`, 1 réplica |
| `translation-service-subscriber`, `translation-service-publisher` | Deployments del `subscriber` y del `publisher`, 1 réplica cada uno |
| `translation-service-engine` | Deployment del motor, 1 réplica, que se sustituye de una sola vez en cada actualización, con un Service en el puerto 8091 solo dentro del clúster |
| `translation-service-migrate` | Job que aplica las migraciones |
| Políticas de red | Solo la API recibe tráfico; solo la API y los workers llegan al motor; nada llega al `worker`, al `subscriber` ni al `publisher` |
| `translation-service` | Cuenta de servicio, sin token montado en los pods |

Todos los contenedores se ejecutan con un usuario que no es root, con un sistema de archivos raíz de solo lectura y sin capacidades de Linux.

La base espera tres secretos. `etc/kubernetes/overlays/example` muestra un overlay que los genera a partir de archivos situados junto a su `kustomization.yaml`:

| Secreto | A partir de | Contiene |
|---|---|---|
| `translation-service-env` | `translation-service.env`, copiado de `translation-service.env.example` | `DATABASE_URL` y `RABBITMQ_URL` |
| `translation-service-keys` | `secrets/keys.json` | Las claves de servicio, montadas en la API |
| `translation-service-engine` | `secrets/engine-token` | El token que comparten la API, los workers y el motor |

El resto de la configuración procede de dos config maps, `translation-service-config` y `translation-service-engine-config`. El overlay de ejemplo añade la dirección pública, activa los eventos, confía en el proxy inverso, fija `WORKER_CONCURRENCY=1` y reduce `ENGINE_MEMORY_SHARE` a 0.75.

```bash
cd etc/kubernetes/overlays/example
cp translation-service.env.example translation-service.env
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
# write secrets/keys.json as in step 3 of Docker Compose
kubectl apply -k .
```

Las claves pueden crearse con la propia imagen, como en el paso 3, o con `node dist/main.keys.js` desde una copia del repositorio después de `npm ci` y `npm run build`.

> [!IMPORTANT]
> El motor planifica su trabajo a partir del límite de procesador de su contenedor, no de lo que pide (su request). La base pide 4 núcleos y 6 GiB y limita el motor a 4 núcleos y 8 GiB, así que el motor planifica a partir de 4 núcleos: con el modelo predeterminado, 1 ranura de 4 hilos. El overlay de ejemplo fija `WORKER_CONCURRENCY=1` para que coincida. Para dar más ranuras al motor, suba su límite en su overlay y suba `WORKER_CONCURRENCY` en la misma medida.

La API responde en el Service `translation-service-api`. La política de red de la API acepta tráfico de los pods del mismo namespace y del namespace llamado `ingress`; adáptela a su controlador de ingress.

## Actualización

1. Lea el registro de cambios de la versión nueva.
2. Ejecute la migración de la versión nueva antes de que arranquen los procesos nuevos.
3. Sustituya las imágenes.

Con Docker Compose, fije `TRANSLATION_IMAGE`, `TRANSLATION_MIGRATE_IMAGE` y `TRANSLATION_ENGINE_IMAGE` con las etiquetas nuevas, o cambie los valores predeterminados en el archivo de Compose, y vuelva a ejecutar `docker compose up -d`: los procesos del plano de control esperan a que termine `migrate` antes de arrancar.

Con Kubernetes, cambie las etiquetas de las tres imágenes en la sección `images` de su overlay, ejecute el job de migración de la versión nueva y aplique el overlay.

Un `worker` que se detiene a mitad de un bloque deja el bloque reservado; otro worker lo toma cuando caduca la reserva, al cabo de cinco minutos. No se pierde trabajo, pero puede retrasarse ese tiempo. [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) amplía la información sobre las actualizaciones.
