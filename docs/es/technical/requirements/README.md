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

<!-- rup-flow:use-cases:start -->

| ID | Use case | Actor | Package | Requirement | Analysis | Design | Implementation | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Traducir textos cortos al momento](./use-cases/translateNow/README.md) | Requester | Immediate | RF-001 | [card](../analysis/use-cases/translateNow/README.md) | [card](../design/use-cases/translateNow/README.md) | [card](../implementation/use-cases/translateNow/README.md) | draft |
| UC-002 | [Pedir una traducción](./use-cases/requestTranslation/README.md) | Requester | Requests | RF-002 | [card](../analysis/use-cases/requestTranslation/README.md) | [card](../design/use-cases/requestTranslation/README.md) | [card](../implementation/use-cases/requestTranslation/README.md) | draft |
| UC-003 | [Pedir una traducción por el bus](./use-cases/orderTranslation/README.md) | Ordering service | Messaging | RF-007, RF-008, RF-014 | [card](../analysis/use-cases/orderTranslation/README.md) | [card](../design/use-cases/orderTranslation/README.md) | [card](../implementation/use-cases/orderTranslation/README.md) | draft |
| UC-004 | [Traducir el contenido](./use-cases/translateContent/README.md) | Requester, Ordering service | Translation | RF-003, RF-004, RF-014 | [card](../analysis/use-cases/translateContent/README.md) | [card](../design/use-cases/translateContent/README.md) | [card](../implementation/use-cases/translateContent/README.md) | draft |
| UC-005 | [Seguir las traducciones](./use-cases/followTranslation/README.md) | Requester | Requests | RF-005, RF-014 | [card](../analysis/use-cases/followTranslation/README.md) | [card](../design/use-cases/followTranslation/README.md) | [card](../implementation/use-cases/followTranslation/README.md) | draft |
| UC-006 | [Leer un resultado traducido](./use-cases/readResult/README.md) | Requester | Requests | RF-006, RF-014 | [card](../analysis/use-cases/readResult/README.md) | [card](../design/use-cases/readResult/README.md) | [card](../implementation/use-cases/readResult/README.md) | draft |
| UC-007 | [Cancelar una traducción](./use-cases/cancelTranslation/README.md) | Requester, Ordering service | Requests | RF-009, RF-007 | [card](../analysis/use-cases/cancelTranslation/README.md) | [card](../design/use-cases/cancelTranslation/README.md) | [card](../implementation/use-cases/cancelTranslation/README.md) | draft |
| UC-008 | [Consultar las rutas y los idiomas](./use-cases/listRoutes/README.md) | Requester | Catalogue | RF-010 | [card](../analysis/use-cases/listRoutes/README.md) | [card](../design/use-cases/listRoutes/README.md) | [card](../implementation/use-cases/listRoutes/README.md) | draft |
| UC-009 | [Operar el servicio](./use-cases/operateService/README.md) | Operator | Operations | RF-011, RF-012, RF-014 | [card](../analysis/use-cases/operateService/README.md) | [card](../design/use-cases/operateService/README.md) | [card](../implementation/use-cases/operateService/README.md) | draft |
| UC-010 | [Crear claves](./use-cases/createKeys/README.md) | Operator | Operations | RF-013 | [card](../analysis/use-cases/createKeys/README.md) | [card](../design/use-cases/createKeys/README.md) | [card](../implementation/use-cases/createKeys/README.md) | draft |
| UC-011 | [Leer los contratos](./use-cases/readContracts/README.md) | Requester | Catalogue | RF-015 | [card](../analysis/use-cases/readContracts/README.md) | [card](../design/use-cases/readContracts/README.md) | [card](../implementation/use-cases/readContracts/README.md) | draft |

### Use-case diagram

![Use cases](./use-case-overview.svg)

### By actor

#### Operator

![Operator](./use-cases-operator.svg)

#### Ordering service

![Ordering service](./use-cases-ordering_service.svg)

#### Requester

![Requester](./use-cases-requester.svg)

<!-- rup-flow:use-cases:end -->

El índice y sus diagramas se generan a partir de las fichas de los casos de uso con el comando `index`. Se editan las fichas (front matter: `actor`, `package`, `includes`, `extends`), no este bloque.

## Convenciones

- `specification.puml` es la fuente de verdad del comportamiento de un caso de uso: un diagrama de estados con la conversación Actor/Sistema.
- La interfaz del servicio es su API HTTP y el bus de mensajes, así que los casos de uso no tienen bocetos de pantalla.
- Cada carpeta de caso de uso contiene `README.md` y `specification.puml`.
