# Use cases

| Actor | Who |
|---|---|
| Requester | An application or a person with a service key or a token |
| Ordering service | A service that sends orders on the message bus and listens to the events |
| Operator | Whoever runs the service |

## UC-1 Translate short texts at once

The requester sends a few texts and a pair, and gets the translations in the same call.
Nothing is stored (**BR-1**: at most `IMMEDIATE_MAX_TEXTS` texts and
`IMMEDIATE_MAX_CHARACTERS` characters).

## UC-2 Ask for a translation

The requester sends texts, segments or a document, its main language and the target
languages. The service checks the limits, stores the request with one entry per target
language and queues its plan.

- A repeated `request.uuid` creates no new work (**BR-2**).
- Content over `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` or `MAX_TARGETS` is
  refused (**BR-3**).

## UC-3 Translate

The worker plans the routes and blocks of every target language, translates the blocks in
parallel and assembles each language.

- Each piece is translated from its own language; what is already in the target language is
  copied; a piece in a language without route is left as it is and counted (**BR-4**).
- A target language without route from the main language fails alone with
  `pair_unsupported` (**BR-5**).
- Segments keep their times; documents keep their format (**BR-6**).
- A full engine makes a block wait without spending an attempt; a failing engine is tried
  again (**BR-7**).
- A request ends `completed` when at least one language is done (**BR-8**).

## UC-4 Follow and read

The requester reads the status and history of a request and of each of its languages,
lists its requests, and reads each result in JSON, WebVTT, SubRip, text or the format of
the document.

- A requester sees only its own requests, unless it has `translations:read_all` (**BR-9**).

## UC-5 Cancel

The requester, or an ordering service, cancels a request; blocks not started are skipped,
content and results are erased.

- A cancellation that arrives before its request leaves the request canceled (**BR-10**).

## UC-6 Order and listen on the bus

An ordering service sends `translate_content` or `cancel_translation` and listens to the
events. Each `translation_completed` carries the whole content of one language, in ordered
parts when it does not fit in `EVENT_MAX_BYTES` (**BR-11**). An event is published if and
only if its change was saved (**BR-12**).

## UC-7 Operate

The operator reads the queue, the metrics, the routes and the capacity of the engine, and
scales workers and engine slots. A job that runs out of attempts fails its language or
request and raises `notification_generated` (**BR-13**).
