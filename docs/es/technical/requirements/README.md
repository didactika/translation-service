---
id: REQ
status: draft
origin: code
sourceOfTruth: code
---

# Requisitos

## Índice

- [Actores](./actors.md)
- [Catálogo de requisitos](./requirements.md)

## Casos de uso

<!-- use-cases:start -->

11 casos de uso, 3 actores.

| ID | Caso de uso | Actor | Paquete | Requisito | Análisis | Diseño | Implementación | Estado |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Traducir textos cortos al momento](./use-cases/translateNow/README.md) | [Solicitante](./context-requester.svg) | Inmediata | RF-001 | [ficha](../analysis/use-cases/translateNow/README.md) | [ficha](../design/use-cases/translateNow/README.md) | [ficha](../implementation/use-cases/translateNow/README.md) | borrador |
| UC-002 | [Pedir una traducción](./use-cases/requestTranslation/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-002 | [ficha](../analysis/use-cases/requestTranslation/README.md) | [ficha](../design/use-cases/requestTranslation/README.md) | [ficha](../implementation/use-cases/requestTranslation/README.md) | borrador |
| UC-003 | [Pedir una traducción por el bus](./use-cases/orderTranslation/README.md) | [Servicio que ordena](./context-ordering-service.svg) | Mensajería | RF-007, RF-008, RF-014 | [ficha](../analysis/use-cases/orderTranslation/README.md) | [ficha](../design/use-cases/orderTranslation/README.md) | [ficha](../implementation/use-cases/orderTranslation/README.md) | borrador |
| UC-004 | [Traducir el contenido](./use-cases/translateContent/README.md) | [Solicitante](./context-requester.svg), [Servicio que ordena](./context-ordering-service.svg) | Traducción | RF-003, RF-004, RF-014 | [ficha](../analysis/use-cases/translateContent/README.md) | [ficha](../design/use-cases/translateContent/README.md) | [ficha](../implementation/use-cases/translateContent/README.md) | borrador |
| UC-005 | [Seguir las traducciones](./use-cases/followTranslation/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-005, RF-014 | [ficha](../analysis/use-cases/followTranslation/README.md) | [ficha](../design/use-cases/followTranslation/README.md) | [ficha](../implementation/use-cases/followTranslation/README.md) | borrador |
| UC-006 | [Leer un resultado traducido](./use-cases/readResult/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-006, RF-014 | [ficha](../analysis/use-cases/readResult/README.md) | [ficha](../design/use-cases/readResult/README.md) | [ficha](../implementation/use-cases/readResult/README.md) | borrador |
| UC-007 | [Cancelar una traducción](./use-cases/cancelTranslation/README.md) | [Solicitante](./context-requester.svg), [Servicio que ordena](./context-ordering-service.svg) | Solicitudes | RF-009, RF-007 | [ficha](../analysis/use-cases/cancelTranslation/README.md) | [ficha](../design/use-cases/cancelTranslation/README.md) | [ficha](../implementation/use-cases/cancelTranslation/README.md) | borrador |
| UC-008 | [Consultar las rutas y los idiomas](./use-cases/listRoutes/README.md) | [Solicitante](./context-requester.svg) | Catálogo | RF-010 | [ficha](../analysis/use-cases/listRoutes/README.md) | [ficha](../design/use-cases/listRoutes/README.md) | [ficha](../implementation/use-cases/listRoutes/README.md) | borrador |
| UC-009 | [Operar el servicio](./use-cases/operateService/README.md) | [Operador](./context-operator.svg) | Operaciones | RF-011, RF-012, RF-014 | [ficha](../analysis/use-cases/operateService/README.md) | [ficha](../design/use-cases/operateService/README.md) | [ficha](../implementation/use-cases/operateService/README.md) | borrador |
| UC-010 | [Crear claves](./use-cases/createKeys/README.md) | [Operador](./context-operator.svg) | Operaciones | RF-013 | [ficha](../analysis/use-cases/createKeys/README.md) | [ficha](../design/use-cases/createKeys/README.md) | [ficha](../implementation/use-cases/createKeys/README.md) | borrador |
| UC-011 | [Leer los contratos](./use-cases/readContracts/README.md) | [Solicitante](./context-requester.svg) | Catálogo | RF-015 | [ficha](../analysis/use-cases/readContracts/README.md) | [ficha](../design/use-cases/readContracts/README.md) | [ficha](../implementation/use-cases/readContracts/README.md) | borrador |

### Diagrama de casos de uso

![Casos de uso](./use-case-overview.svg)

### Por actor

#### Operador

![Operador](./use-cases-operator.svg)

#### Servicio que ordena

![Servicio que ordena](./use-cases-orderingservice.svg)

#### Solicitante

![Solicitante](./use-cases-requester.svg)

<!-- use-cases:end -->

El índice y sus diagramas se generan a partir de las fichas de los casos de uso con el comando `index`. Se editan las fichas (front matter: `actor`, `package`, `includes`, `extends`), no este bloque.

## Convenciones

- `specification.puml` es la fuente de verdad del comportamiento de un caso de uso: un diagrama de estados con la conversación Actor/Sistema.
- La interfaz del servicio es su API HTTP y el bus de mensajes, así que los casos de uso no tienen bocetos de pantalla.
- Cada carpeta de caso de uso contiene `README.md` y `specification.puml`.
