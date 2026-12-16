---
id: IMP
status: draft
origin: code
sourceOfTruth: code
---

# Implementación

Esta carpeta une el modelo con el código. El [mapa del código](./code-map.md) enumera cada elemento del modelo y dónde vive; cada caso de uso tiene una ficha con su código y sus pruebas. Las rutas empiezan en la raíz del repositorio: `src/` para el plano de control, `engine/` para el motor de traducción, `tests/` y `engine/tests/` para las pruebas.

| ID | Caso de uso | Ficha |
| --- | --- | --- |
| UC-001 | Traducir textos cortos al momento | [implementación](./use-cases/translateNow/README.md) |
| UC-002 | Pedir una traducción | [implementación](./use-cases/requestTranslation/README.md) |
| UC-003 | Pedir una traducción por el bus | [implementación](./use-cases/orderTranslation/README.md) |
| UC-004 | Traducir el contenido | [implementación](./use-cases/translateContent/README.md) |
| UC-005 | Seguir las traducciones | [implementación](./use-cases/followTranslation/README.md) |
| UC-006 | Leer un resultado traducido | [implementación](./use-cases/readResult/README.md) |
| UC-007 | Cancelar una traducción | [implementación](./use-cases/cancelTranslation/README.md) |
| UC-008 | Consultar las rutas y los idiomas | [implementación](./use-cases/listRoutes/README.md) |
| UC-009 | Operar el servicio | [implementación](./use-cases/operateService/README.md) |
| UC-010 | Crear claves | [implementación](./use-cases/createKeys/README.md) |
| UC-011 | Leer los contratos | [implementación](./use-cases/readContracts/README.md) |
