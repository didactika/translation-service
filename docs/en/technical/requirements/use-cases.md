---
title: Use cases
summary: Who uses the service and for what, as seven use cases, with the business rules that govern each one.
order: 20
---

# Use cases

This document lists who uses the service, the seven use cases and the rules that govern them. The rules are numbered `BR-1` to `BR-13`; [Traceability](../implementation/traceability.md) points each one to the code and the tests.

| Actor | Who |
|---|---|
| Requester | An application or a person with a service key or a token |
| Ordering service | A service that sends orders on the message bus and listens to the events |
| Operator | Whoever runs the service |

## UC-1 Translate short texts at once

The requester sends a few texts and a pair of languages, and gets the translations in the same call. Nothing is stored.

- **BR-1** At most `IMMEDIATE_MAX_TEXTS` texts and `IMMEDIATE_MAX_CHARACTERS` characters.

## UC-2 Ask for a translation

The requester sends texts, segments or a document, its main language and the target languages. The service checks the limits, stores the request with one entry per target language and queues its plan.

- **BR-2** A repeated `request.uuid` creates no new work.
- **BR-3** Content over `MAX_UNITS`, `MAX_CHARACTERS`, `UNIT_MAX_CHARACTERS` or `MAX_TARGETS` is refused.

## UC-3 Translate

The worker plans the routes and blocks of every target language, translates the blocks in parallel through the engine and assembles each language.

- **BR-4** Each piece is translated from its own language; what is already in the target language is copied; a piece in a language without a route is left as it is and counted.
- **BR-5** A target language without a route from the main language fails alone with `pair_unsupported`.
- **BR-6** Segments keep their times; documents keep their format.
- **BR-7** A full engine makes a block wait without spending an attempt; a failing engine is tried again, each failure spending an attempt.
- **BR-8** A request ends `completed` when at least one language is done.

## UC-4 Follow and read

The requester reads the status and history of a request and of each of its languages, lists its requests, and reads each result as JSON, WebVTT, SubRip, text or the format of the document.

- **BR-9** A requester sees only its own requests, unless it has `translations:read_all`.

## UC-5 Cancel

The requester, or an ordering service, cancels a request; blocks not started are skipped, content and results are erased.

- **BR-10** A cancellation that arrives before its request leaves the request canceled.

## UC-6 Order and listen on the bus

An ordering service sends `translate_content` or `cancel_translation` and listens to the events.

- **BR-11** Each `translation_completed` carries the whole content of one language, in ordered parts when it does not fit in `EVENT_MAX_BYTES`.
- **BR-12** An event is published if and only if its change was saved.

## UC-7 Operate

The operator reads the queue, the metrics, the routes and the capacity of the engine, chooses the models of the engine, and scales workers and engine slots.

- **BR-13** A job that runs out of attempts fails its language or request and raises `notification_generated`.
