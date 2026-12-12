# Decisions

| Id | Decision | Alternatives | Why |
|---|---|---|---|
| DEC-1 | One generic service for texts, segments and documents, with one order, `translate_content` | One service or order per kind | One model of request; the kind only decides how content is taken apart and put back |
| DEC-2 | A control plane in TypeScript and a separate engine in Python, over `engine/v1` with a token | One Python service with its own queue | The control plane follows the standard of every service; the engine is only compute |
| DEC-3 | Blocks of one source language per target, independent jobs; one assembly per language | One job per request | Parallel work on any worker; a failure repeats a block, not a request |
| DEC-4 | Each piece translated from its own language; copied when already in the target; left and counted without route | One language per request | Multilingual content comes out right |
| DEC-5 | A language without route from the main language fails alone; the request completes if one is done | Fail the whole request | One missing pair does not cost the others |
| DEC-6 | Documents taken apart into text and markup, and put back | Send documents whole to the model | Models break markup; code and links must not be translated |
| DEC-7 | Immediate translation in the API for short texts only | Everything asynchronous | An online translator answers at once; limits keep the API responsive |
| DEC-8 | The whole content of a language travels in `translation_completed`, in ordered parts above `EVENT_MAX_BYTES`, plain JSON | Events without content; gzip | Consumers never need the API; the messaging library reads JSON |
| DEC-9 | Fingerprints on a canonical JSON of the items, or on the text of a document | On the JSON as stored | PostgreSQL reorders keys in `jsonb` |
| DEC-10 | The request row is locked before closing it | Count open languages without a lock | Two languages finishing at once would both miss the close |
| DEC-11 | The content is forgotten when a request ends | Keep it with the request | Less data kept; results stay for their retention |
| DEC-12 | Engine image without models for the CI, with models for the release | Download models in every CI run | Fast CI; releases carry everything they need and never download while working |
| DEC-13 | Contracts in `docs/api`, checked by the tests both ways | Generated from decorators | Examples and prose, kept honest by the tests |
