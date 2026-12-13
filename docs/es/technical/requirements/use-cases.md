---
title: Casos de uso
summary: Quién usa el servicio y para qué, en forma de siete casos de uso, con las reglas de negocio que rigen cada uno.
order: 20
---

# Casos de uso

Este documento enumera quién usa el servicio, los siete casos de uso y las reglas que los rigen. Las reglas se numeran de `BR-1` a `BR-13`; [Trazabilidad](../implementation/traceability.md) lleva cada una al código y a las pruebas.

| Actor | Quién |
|---|---|
| Solicitante | Una aplicación o una persona con una clave de servicio o un token |
| Servicio que envía órdenes | Un servicio que envía órdenes por el bus de mensajes y escucha los eventos |
| Operador | Quien opera el servicio |

## UC-1 Traducir textos cortos al momento

El solicitante envía unos pocos textos y un par de idiomas, y obtiene las traducciones en la misma llamada. No se guarda nada.

- **BR-1** Como máximo `IMMEDIATE_MAX_TEXTS` textos y `IMMEDIATE_MAX_CHARACTERS` caracteres.

## UC-2 Pedir una traducción

El solicitante envía textos, segmentos o un documento, su idioma principal y los idiomas de destino. El servicio comprueba los límites, guarda la solicitud con una entrada por idioma de destino y pone su plan en la cola.

- **BR-2** Un `request.uuid` repetido no crea trabajo nuevo.
- **BR-3** Se rechaza el contenido que supera `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` o `MAX_TARGETS`.

## UC-3 Traducir

El `worker` planifica las rutas y los bloques de cada idioma de destino, traduce los bloques en paralelo a través del motor y ensambla cada idioma.

- **BR-4** Cada fragmento se traduce desde su propio idioma; lo que ya está en el idioma de destino se copia; un fragmento en un idioma sin ruta se deja tal cual y se cuenta.
- **BR-5** Un idioma de destino sin ruta desde el idioma principal falla por separado con `pair_unsupported`.
- **BR-6** Los segmentos conservan sus tiempos; los documentos conservan su formato.
- **BR-7** Un motor lleno hace esperar a un bloque sin gastar un intento; un motor que falla se reintenta, y cada fallo gasta un intento.
- **BR-8** Una solicitud termina en `completed` cuando al menos un idioma ha terminado.

## UC-4 Seguir y leer

El solicitante lee el estado y el historial de una solicitud y de cada uno de sus idiomas, enumera sus solicitudes y lee cada resultado en JSON, WebVTT, SubRip, texto o el formato del documento.

- **BR-9** Un solicitante ve solo sus propias solicitudes, salvo que tenga `translations:read_all`.

## UC-5 Cancelar

El solicitante, o un servicio que envía órdenes, cancela una solicitud; los bloques no empezados se omiten y el contenido y los resultados se borran.

- **BR-10** Una cancelación que llega antes que su solicitud deja la solicitud cancelada.

## UC-6 Enviar órdenes y escuchar en el bus

Un servicio que envía órdenes envía `translate_content` o `cancel_translation` y escucha los eventos.

- **BR-11** Cada `translation_completed` lleva el contenido completo de un idioma, en partes ordenadas cuando no cabe en `EVENT_MAX_BYTES`.
- **BR-12** Un evento se publica si y solo si se guardó su cambio.

## UC-7 Operar

El operador lee la cola, las métricas, las rutas y la capacidad del motor, elige los modelos del motor y escala los workers y las ranuras del motor.

- **BR-13** Un trabajo que agota sus intentos hace fallar su idioma o su solicitud y genera `notification_generated`.
