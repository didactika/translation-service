---
id: UC-001
name: translateNow
title: Traducir textos cortos al momento
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Traducir textos cortos al momento — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/translateNow/README.md) | **Análisis** | [Diseño](../../../design/use-cases/translateNow/README.md) | [Implementación](../../../implementation/use-cases/translateNow/README.md) | [Pruebas](../../../implementation/use-cases/translateNow/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/translateNow/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Requester | actor | Envía unos pocos textos y espera. |
| Translate API | boundary | Comprueba la credencial, el permiso y el cuerpo; responde con los textos y la ruta. |
| Immediate translator | control | Comprueba los límites, copia un par de un mismo idioma y hace una sola llamada urgente al motor. |
| Translation engine | boundary | Traduce los textos con la ruta del par. |
| Broken check | control | Vuelve a traducir lo que parece roto; conserva lo que escribió el modelo para lo que sigue roto y lo nombra, así que la llamada nunca falla por textos rotos. |
| Route | entity | El modelo y la puntuación del par. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 6 |
| A1: mismo idioma | 2 responde de inmediato con la ruta `copy` |
| A2, A3: textos que siguen rotos | 4 los conserva como se escribieron; 6 los devuelve nombrados en `errors` |
| E1-E3 | 1 o 2 rechazan |
| E4-E6: motor ocupado, ausente, sin ruta | 3 o 4 fallan; 6 responde `503` o `422` |

## Notas

No se guarda nada: la llamada al motor es todo el caso de uso. Es urgente, así que espera un momento a que haya un hueco en lugar de rechazarse de inmediato como un bloque.
