---
title: Segments and alignment
summary: Why timed segments are joined into sentences before they are translated, how each translated sentence is shared back among its segments, and how the engine deals with translations that come out broken.
order: 40
---

A timed segment is often half a sentence. Translated alone, it loses its sense, and the words of a language do not come in the same order as those of another. The engine therefore translates whole sentences and then gives each segment its part of the translation. This page explains both steps, and what happens when a model writes something unusable.

## Joining segments into sentences

Before it translates the segments of a block, the engine joins consecutive segments into sentences. A new sentence starts:

- after a pause of more than 800 milliseconds between the end of one segment and the start of the next;
- after a segment that ends a sentence, with `.`, `?`, `!`, `¿`, `¡`, `…` or their full-width forms;
- when the sentence would grow past 220 characters.

A sentence shorter than 15 characters is merged into the next one, or into the previous one when it is the last.

Before joining, the text of each segment is cleaned of the noise that machine-written text often carries: a few stray characters of another script in a Latin text are removed, runs of three or more equal punctuation marks become two, and repeated spaces become one.

The control plane helps by cutting blocks of segments where a sentence ends. A block holds at most `BLOCK_UNITS` consecutive segments of one language; when a segment in the last fifth of the block ends a sentence, the block is cut after it, so that the engine receives whole sentences. Segments in another language start a block of their own.

## Sharing a sentence back among its segments

Once a sentence is translated, each of its segments must get the words of the translation that come from its own words, in order, without losing any. The engine does it in one of two ways.

### By attention, with OPUS-MT

While a model writes each word of a translation it *looks at* the words of the original; how much it looks at each one is its *attention*. The OPUS-MT models of the engine are converted so that they give back the attention of one layer of their decoder, layer 4, averaged over its heads.

The engine adds that attention up word by word and gives each translated word, as far as the order of the words allows, to the segment whose original words the model looked at while it wrote it. It chooses the cut points that keep the most attention inside each segment, with a small preference for cutting after a punctuation mark that closes a clause (`.`, `?`, `!`, `…`, `,`, `;`, `:`). Matching words with the words of the original in this way is called *alignment*.

When the words of the attention cannot be matched with the words of the text, the engine falls back to sharing by length.

### By length, with the other models

NLLB-200 and M2M100 do not give back their attention. The engine then gives each segment a share of the translated words in proportion to the characters of its original text, and moves each cut to a nearby punctuation mark when there is one close enough: within 12 characters, or within 35 % of the share of the segment if that is more.

### What the difference looks like

A check inside the engine, with the real weights of the models, translated these three Spanish timed segments into English:

| Segment | Original |
|---|---|
| 1 | La fotosíntesis es el proceso por el que |
| 2 | las plantas convierten la luz del sol en energía química. |
| 3 | En esta lección veremos cómo se calcula el área de un triángulo. |

The first two segments form one sentence; the third is a sentence of its own.

| Segment | OPUS-MT, shared by attention | NLLB-200 600M, shared by length |
|---|---|---|
| 1 | Photosynthesis is the process by which | Photosynthesis is the process by |
| 2 | plants convert sunlight into chemical energy. | which plants convert sunlight into chemical energy. |
| 3 | In this lesson we will see how to calculate the area of a triangle. | In this lesson, we'll see how to calculate the area of a triangle. |

Both translations of the sentence are right. With attention, "by which" stays in the first segment, with "por el que", which it translates. By length, "which" moves to the second segment, into a span of time after the words it belongs with. This is what alignment is for: each segment holds the words that belong to its own span of time.

The [study on segment alignment](page:studies/segment-alignment) measured the difference on many sentences. On a set of real timed segments, the share of words that landed in a segment other than their own fell from 3.88 % by length to 1.43 % with attention.

## Long texts

A text or a sentence longer than 220 characters is cut into pieces of similar length, at the end of a sentence when possible, otherwise after a comma, otherwise at a space. The pieces are translated in the same batch and joined again; their attention is joined too, so that alignment still works.

## Broken translations

A translation model sometimes fails in a recognisable way: it repeats a word or a phrase in a loop, or writes something much longer than the original. The engine checks every translation and considers it *broken* when:

- it is empty;
- it is more than eight times as long as the original, plus 32 characters;
- a character is repeated eight times or more in a row, or a word five times or more in a row;
- it has at least 12 words, at most a quarter of them different, and the same run of three words four times or more;
- a long word is made of the same few letters repeated.

A repetition the original already has is the speaker's, not the model's: when the original repeats a word or a syllable (`bla bla bla bla bla`), only the first two rules apply to its translation.

A broken translation is translated once more, this time forbidding the model to repeat any run of three tokens. If it is still broken:

- a very short text, of at most 6 characters and without spaces, keeps its original text;
- a longer text is left empty;
- its position is returned to the service, which lists the piece in the `review` of the target language: `[{"index": 2, "reason": "broken"}]`, where `index` is the position of the item (text or segment) in the content. The language still ends `done`;
- when all the translations of a call come out broken, the engine refuses the call with `translation_broken`, and the target language of that block fails with that reason.

The engine counts the translations it had to repeat and those that stayed broken in its metrics; see [Operations](page:guides/operations).

## What stays the same

- The number of segments, their order and their times never change.
- A segment that had no text keeps no text.
- A segment in a language without a route into the target language is left as it was, and the WebVTT form of the result marks it with a `<lang>` span.

[Translate timed segments](page:guides/translate-timed-segments) shows a complete request.
