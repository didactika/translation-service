# Vision

## The problem

Translating is easy for one short text and hard for everything else: subtitles lose their
timing when they are translated as plain text, documents lose their markup, a text with a
fragment in another language comes out wrong, a long job is lost when a machine fails, and
each application ends up wiring its own model and its own queue.

## The product

**Translation of loose texts, timed segments and whole documents, by the best route the
machine has for each pair, keeping the times of segments and the format of documents.**

| Stakeholder | Needs | How the service answers |
|---|---|---|
| Applications | Translate anything without caring how | One request by API or by order; short texts at once; the result in the event or by API |
| Subtitle workflows | The same segments, with their times, in other languages | Sentences joined before translating and shared back by the alignment of the model |
| Document workflows | The same document in another language | Markdown and HTML taken apart and put back with their markup |
| Multilingual content | Each part from its own language | Pieces translated from their own language; what is already in the target is copied |
| Operators | Use the machine fully, never run out of memory | Blocks in parallel; an engine that admits work by budget and says when it is full |
| Security | No open door to the data | Scopes, own requests only, engine without public port, content forgotten when done |

## Qualities

| Quality | Target | Measured |
|---|---|---|
| Speed | The model is the only bottleneck | The control plane alone handles about 1,275 segment translations per second ([performance](../performance.md)) |
| Timing | Segments keep their times | Tested: every segment comes back with its `start_ms` and `end_ms` |
| Format | Documents keep their markup | Tested round trips of plain text, Markdown and HTML |
| Independence | A failing language does not hold back the others | Tested: one language fails, the others complete |

## Out of scope

- Knowing where the content comes from or what it is for: the service gives back a
  `reference` it does not interpret.
- Transcribing, captioning or storing files: other services do that, from its events.
- Keeping content: it is forgotten once the request ends, and results after
  `RESULT_RETENTION_HOURS`.
