---
id: ACT
status: draft
origin: code
sourceOfTruth: code
---

# Actores

| Actor | Tipo | Objetivo | Casos de uso relacionados |
| --- | --- | --- | --- |
| Solicitante | Principal | Traducir contenido por HTTP: al momento para textos cortos, o con una solicitud que seguir, leer y cancelar; leer las rutas y los contratos del despliegue. Una aplicación o una persona con una clave de servicio o un token, con los permisos `translations:write` y `translations:read` (`translations:read_all` para ver todas las solicitudes). | [UC-001](./use-cases/translateNow/README.md), [UC-002](./use-cases/requestTranslation/README.md), [UC-005](./use-cases/followTranslation/README.md), [UC-006](./use-cases/readResult/README.md), [UC-007](./use-cases/cancelTranslation/README.md), [UC-008](./use-cases/listRoutes/README.md), [UC-011](./use-cases/readContracts/README.md) |
| Servicio que ordena | Principal | Traducir contenido por el bus de mensajes: enviar `translate_content` o `cancel_translation` y escuchar los eventos. | [UC-003](./use-cases/orderTranslation/README.md), [UC-007](./use-cases/cancelTranslation/README.md) |
| Operador | Principal | Operar el servicio: crear claves, elegir los modelos y las rutas, y vigilar la salud, la cola y el motor. Tiene `operations:read` y ejecuta las imágenes. | [UC-009](./use-cases/operateService/README.md), [UC-010](./use-cases/createKeys/README.md) |
