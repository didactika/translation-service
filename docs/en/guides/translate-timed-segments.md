---
title: Translate timed segments
summary: How to translate timed segments into one or more languages so that every segment keeps its times, including segments in other languages, and how to get the result as WebVTT or SubRip.
order: 30
---

This guide translates timed segments, pieces of text each tied to a span of time, into other languages. The result has the same segments, with the same times, in each target language. To understand how the engine keeps the words of each segment in place, read [Segments and alignment](page:concepts/segments-and-alignment).

## What you need

- A credential with the scopes `translations:write` and `translations:read`.
- The segments, each with its start and end in milliseconds. The service takes segments as JSON; if you have a WebVTT or SubRip file, turn each cue into one segment.

## 1. Ask for the translation

Send every segment of the file in one request, in their order. The engine joins neighbouring segments into sentences, which it can only do with the segments around each one.

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://translation.example.org/v1/translations -d '{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "course-2026/unit-01", "priority": "normal" },
  "source_language": "es",
  "target_languages": ["en", "fr"],
  "content": {
    "type": "segments",
    "items": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
    ]
  }
}'
```

| Field of a segment | Meaning |
|---|---|
| `start_ms`, `end_ms` | When the segment starts and ends, in whole milliseconds from 0. `end_ms` may not be before `start_ms` |
| `text` | The text of the segment |
| `language` | Only when the segment is not in `source_language` |

The answer is `201 Created` with the request in the status `queued`. Keep the `uuid`: you need it to follow the request and to read the results. Sending the same body again answers `200` with the same request and creates no new work.

Choose the `priority` by urgency: `high` work is taken before `normal`, and `normal` before `low`.

## 2. Segments in other languages

A run of segments may hold passages in another language, such as a quotation. Mark each such segment with its `language`. For every target language:

- a segment already in the target language is copied;
- a segment in a language with a route into the target language is translated from its own language;
- a segment in a language without a route into the target language is left as it is, and keeps its `language` in the result.

For example, with the default model, a Spanish file with one segment in German translated into English: the German segment has no route into English, so it is left in German and counted in `untranslated`. In the WebVTT form of the result it is marked with a `<lang>` span:

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Welcome to the first session of the course.

00:00:05.000 --> 00:00:07.100
<lang de>Guten Morgen.</lang>
```

The request still completes. Only when no route translates the main language into a target language does that language fail, with `pair_unsupported`.

## 3. Follow it

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

Each entry of `targets` says how far its language is: `blocks.done` of `blocks.total`, then `done`. You can read the result of a language as soon as that language is `done`, even if others are still working. [Follow and cancel](page:guides/follow-and-cancel) describes every field; with the message bus you do not need to ask, see [Events and orders](page:guides/events-and-orders).

## 4. Read the segments

```bash
curl -H "authorization: Bearer svk_ingest.…" \
  "https://translation.example.org/v1/translations/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/targets/fr/result?format=srt"
```

| `format` | Content type | What you get |
|---|---|---|
| `json` (default) | `application/json` | The segments with their times, the routes used and the fingerprint |
| `vtt` | `text/vtt` | A WebVTT file. Segments left in another language are wrapped in `<lang xx>`, and `&`, `<` and `>` are escaped |
| `srt` | `application/x-subrip` | A SubRip file, numbered from 1 |
| `text` | `text/plain` | The text of each segment, one per line, without times |

A SubRip result looks like this:

```text
1
00:00:01,200 --> 00:00:04,380
Bienvenue à la première session du cours.

2
00:00:08,400 --> 00:00:11,900
Commençons par la liste de lecture.
```

## What to expect

- The number of segments, their order and their times are always those you sent.
- A sentence spread over several segments is translated as one sentence, and each segment gets the words that come from its own words. With the default model the engine uses the attention of the model; with NLLB-200 and M2M100 it shares by length, and a word can land in the next segment.
- A pause of more than 800 milliseconds, or a segment that ends a sentence, starts a new sentence.
- A sentence of fewer than 15 characters, such as "Sí.", is joined to the next one, or to the previous one at the end, so that the model has more to work with.

## When it fails

| Symptom | Cause | What to do |
|---|---|---|
| `400 invalid_request` with `end_ms` in `detail` | A segment ends before it starts | Correct the times |
| `422 content_too_large` | More than `MAX_UNITS` segments (50,000), more than `MAX_CHARACTERS` characters (5,000,000), or one segment longer than `UNIT_MAX_CHARACTERS` (20,000) | Split the file into several requests |
| A language `failed` with `pair_unsupported` | No route translates the main language into it | See [Choose a model](page:guides/choose-a-model) |
| A language `failed` with `translation_broken` | The engine could not translate any sentence of a block | Check the text of the segments of that language, for example text that is not written in any language |
| A language is `done` with entries in `review` | Those segments came out broken twice and are empty in the result | Check the original text of those segments, for example a word repeated in a loop by the transcription |
| `409 result_not_ready` | The language is not `done` yet | Wait |
