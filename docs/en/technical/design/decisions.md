---
title: Decisions
summary: The decisions that shaped the service, the alternatives that were considered and why each one was taken.
order: 30
---

# Decisions

Each decision has an identifier used in the other technical documents.

| Id | Decision | Alternatives | Why |
|---|---|---|---|
| DEC-1 | One generic service for texts, segments and documents, with one order, `translate_content` | One service or order per kind | One model of request; the kind only decides how content is taken apart and put back |
| DEC-2 | A control plane in TypeScript and a separate engine in Python, over `engine/v1` with a token | One Python service with its own queue | The control plane follows the standard of every service; the engine is only compute |
| DEC-3 | Blocks of one source language per target language, independent jobs; one assembly per language | One job per request | Parallel work on any worker; a failure repeats a block, not a request |
| DEC-4 | Each piece translated from its own language; copied when already in the target language; left and counted without a route | One language per request | Multilingual content comes out right |
| DEC-5 | A language without a route from the main language fails alone; the request completes if one is done | Fail the whole request | One missing pair does not cost the others |
| DEC-6 | Documents taken apart into text and markup, and put back | Send documents whole to the model | Models break markup; code and links must not be translated |
| DEC-7 | Immediate translation in the API for short texts only | Everything asynchronous | An online translator answers at once; limits keep the API responsive |
| DEC-8 | The whole content of a language travels in `translation_completed`, in ordered parts above `EVENT_MAX_BYTES`, plain JSON | Events without content; compressed events | Consumers never need the API; the messaging library reads JSON |
| DEC-9 | Fingerprints on a canonical JSON of the items, or on the text of a document | On the JSON as stored | PostgreSQL reorders the keys of `jsonb` |
| DEC-10 | The request row is locked before it is closed | Count open languages without a lock | Two languages finishing at once would both miss the close |
| DEC-11 | The content is forgotten when a request ends | Keep it with the request | Less data kept; results stay for their retention |
| DEC-12 | An engine image without models for the tests, with models for the release | Download models in every run of the tests | Fast tests; releases carry everything they need and never download while working |
| DEC-13 | Contracts in `docs/api`, checked by the tests both ways | Generated from decorators | Examples and prose, kept honest by the tests |
| DEC-14 | OPUS-MT tc-bible-big, a pair of models run with CTranslate2 and int8 weights, as the default model | A language model; NLLB-200 or M2M100; Argos Translate one sentence at a time, as before | In the study it translated as well as the best engine (COMET 87.4 against 87.7, a difference that is not conclusive) at 171 words per second, nine times faster; it gives back its attention for subtitles; Apache 2.0 licence |
| DEC-15 | Segments joined into sentences, and each translation shared back by the attention of the model when it gives it, by length otherwise | Translate each segment alone; share always by length | Half a sentence loses its sense; attention cut the words placed outside their segment from 3.88 % to 1.43 % on real recordings |
| DEC-16 | A choice of built-in models by `ENGINE_MODEL`, and a routes file that mixes models and gives each pair to the best score; only straight routes | One fixed model; routes in two steps | Other languages without changing code; a route in two steps led in only 4 of 20 directions, by less than one point, which is not conclusive |
| DEC-17 | Messages on the bus may be signed with Ed25519 and carry sensitive fields sealed for their receiver (X25519, HKDF-SHA256, AES-256-GCM), each part optional and off by default, with keys named by their fingerprint; a rejected message is acknowledged and logged, never retried. This service seals and expects no field | TLS alone; one shared secret (HMAC) for every service; encrypting whole messages | TLS protects only the way, not the broker and its queues. A shared secret would let any service sign as any other, while public keys limited by type do not. Sealing only the fields that grant access keeps routing and logs readable. Fingerprints let a key be rotated by listing the new one next to the old one. Retrying a rejected message would not make it trustworthy |
