---
title: Decisiones
summary: Las decisiones que dieron forma al servicio, las alternativas que se consideraron y por qué se tomó cada una.
order: 30
---

# Decisiones

Cada decisión tiene un identificador que se usa en los demás documentos técnicos.

| Id | Decisión | Alternativas | Por qué |
|---|---|---|---|
| DEC-1 | Un servicio genérico para textos, segmentos y documentos, con una sola orden, `translate_content` | Un servicio u orden por tipo | Un único modelo de solicitud; el tipo solo decide cómo se descompone y se recompone el contenido |
| DEC-2 | Un plano de control en TypeScript y un motor separado en Python, sobre `engine/v1` con un token | Un servicio en Python con su propia cola | El plano de control sigue el estándar de todos los servicios; el motor es solo cálculo |
| DEC-3 | Bloques de un solo idioma de origen por idioma de destino, como trabajos independientes; un ensamblaje por idioma | Un trabajo por solicitud | Trabajo en paralelo en cualquier worker; un fallo repite un bloque, no una solicitud |
| DEC-4 | Cada fragmento se traduce desde su propio idioma; se copia cuando ya está en el idioma de destino; sin ruta, se deja y se cuenta | Un idioma por solicitud | El contenido multilingüe sale bien |
| DEC-5 | Un idioma sin ruta desde el idioma principal falla por separado; la solicitud se completa si uno ha terminado | Hacer fallar la solicitud entera | Un par ausente no perjudica a los demás |
| DEC-6 | Los documentos se descomponen en texto y marcado, y se recomponen | Enviar los documentos enteros al modelo | Los modelos rompen el marcado; el código y los enlaces no deben traducirse |
| DEC-7 | Traducción inmediata en la API solo para textos cortos | Todo asíncrono | Un traductor en línea responde al momento; los límites mantienen la API ágil |
| DEC-8 | Todo el contenido de un idioma viaja en `translation_completed`, en partes ordenadas por encima de `EVENT_MAX_BYTES`, en JSON plano | Eventos sin contenido; eventos comprimidos | Los consumidores nunca necesitan la API; la biblioteca de mensajería lee JSON |
| DEC-9 | Huellas sobre un JSON canónico de los elementos, o sobre el texto de un documento | Sobre el JSON tal como se guarda | PostgreSQL reordena las claves de `jsonb` |
| DEC-10 | La fila de la solicitud se bloquea antes de cerrarla | Contar los idiomas abiertos sin bloqueo | Dos idiomas que terminan a la vez dejarían ambos de cerrarla |
| DEC-11 | El contenido se olvida cuando termina una solicitud | Conservarlo con la solicitud | Se guardan menos datos; los resultados se mantienen durante su retención |
| DEC-12 | Una imagen del motor sin modelos para las pruebas, y con modelos para la versión publicada | Descargar los modelos en cada ejecución de las pruebas | Pruebas rápidas; las versiones publicadas llevan todo lo que necesitan y nunca descargan nada mientras trabajan |
| DEC-13 | Contratos en `docs/api`, comprobados por las pruebas en ambos sentidos | Generados a partir de decoradores | Ejemplos y explicaciones, que las pruebas mantienen fieles |
| DEC-14 | OPUS-MT tc-bible-big, una pareja de modelos ejecutados con CTranslate2 y pesos int8, como modelo predeterminado | Un modelo de lenguaje; NLLB-200 o M2M100; Argos Translate una frase cada vez, como antes | En el estudio tradujo tan bien como el mejor motor (COMET 87.4 frente a 87.7, una diferencia no concluyente) a 171 palabras por segundo, nueve veces más rápido; devuelve su atención para los subtítulos; licencia Apache 2.0 |
| DEC-15 | Los segmentos se unen en frases, y cada traducción se reparte de nuevo por la atención del modelo cuando la devuelve y, si no, por longitud | Traducir cada segmento por separado; repartir siempre por longitud | Media frase pierde su sentido; la atención redujo las palabras colocadas fuera de su segmento del 3.88 % al 1.43 % en grabaciones reales |
| DEC-16 | Una elección de modelos incorporados mediante `ENGINE_MODEL`, y un archivo de rutas que combina modelos y asigna cada par a la mejor puntuación; solo rutas directas | Un único modelo fijo; rutas en dos pasos | Otros idiomas sin cambiar el código; una ruta en dos pasos lideró solo en 4 de 20 direcciones, por menos de un punto, lo que no es concluyente |
| DEC-17 | Los mensajes del bus pueden firmarse con Ed25519 y llevar campos sensibles sellados para su receptor (X25519, HKDF-SHA256, AES-256-GCM), cada parte opcional y desactivada por defecto, con las claves identificadas por su huella; un mensaje rechazado se confirma y se registra, nunca se reintenta. Este servicio no sella ni espera ningún campo | Solo TLS; un único secreto compartido (HMAC) para todos los servicios; cifrar los mensajes completos | TLS protege solo el trayecto, no el broker ni sus colas. Un secreto compartido permitiría a cualquier servicio firmar como cualquier otro, mientras que las claves públicas limitadas por tipo no lo permiten. Sellar solo los campos que dan acceso mantiene legibles el enrutamiento y los registros. Las huellas permiten rotar una clave incluyendo la nueva junto a la anterior. Reintentar un mensaje rechazado no lo haría fiable |
