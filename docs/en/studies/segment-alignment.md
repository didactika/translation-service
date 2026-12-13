---
title: Segment alignment
summary: How many translated words land in a subtitle segment other than their own when a sentence is shared among its segments by length or by the attention of the model, measured on two sets of subtitles.
order: 40
---

Subtitle segments are joined into sentences before they are translated, and each translated sentence must then be shared back among its segments. A word that lands in the wrong segment appears on screen before or after it is spoken. This page gives the study that measured how often that happens with two ways of sharing. [Segments and alignment](page:concepts/segments-and-alignment) explains how the engine does it.

## What was measured

| Condition | Value |
|---|---|
| Ways of sharing | **By length**: each segment gets a share of the translated words in proportion to its share of the original text. **By attention**: each translated word goes to the segment whose original words the model looked at while it wrote it, using the attention of one layer of its decoder, layer 4, recorded with the head setting 16 |
| Sets | The subtitles of real recordings of lessons: 1,960 pieces in 828 groups. The subtitles of the FLEURS set of read speech: 1,092 pieces in 460 groups |
| Measures | **Words outside their segment**: the share of translated words placed in a segment other than their own. **F1 of the cuts**: how well the cuts between segments match the right ones, missing and wrong cuts combined in one figure; 100 % is perfect |

The *attention* of a translation model is what it looks at in the original while it writes each word. Using it to match each translated word with the words of the original is called *alignment*.

## The result

| Set | Words outside their segment, by length | Words outside their segment, by attention | F1 of the cuts, by length | F1 of the cuts, by attention |
|---|---|---|---|---|
| Real recordings | 3.88 % | 1.43 % | 82.21 % | 84.04 % |
| FLEURS | 2.63 % | 0.71 % | 82.05 % | 83.57 % |

The figures by attention are those of its best setting.

- On the subtitles of real recordings, attention cut the words placed outside their own segment from 3.88 % to 1.43 %, to less than half.
- On the read speech of FLEURS, from 2.63 % to 0.71 %, to about a quarter.
- The F1 of the cuts rose by 1.83 points on the real recordings and by 1.52 on FLEURS.

The study's own summary, "3.9 % → 1.4 %", is the set of real recordings.

## The settings of the attention

The study tried the attention with twelve settings, named in its result file by three parameters, `s`, `p` and `b`. The sources of the study do not define these parameters, so only their values are given here. Many settings give the same result: on the real recordings every setting with `b0.15` gives 1.43 % and every setting with `b0.0` gives 1.52 %; on FLEURS, 0.71 % and 0.75 %.

| Set | How the sentence is shared | Words outside their segment (%) | F1 of the cuts (%) | Pieces | Groups |
|---|---|---|---|---|---|
| Real recordings | By length only | 3.88 | 82.21 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.0 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.0 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.15 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.15 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.3 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.0 p0.3 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.0 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.0 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.15 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.15 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.3 b0.0 | 1.52 | 83.97 | 1960 | 828 |
| Real recordings | By attention, setting s0.5 p0.3 b0.15 | 1.43 | 84.04 | 1960 | 828 |
| FLEURS | By length only | 2.63 | 82.05 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.0 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.0 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.15 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.15 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.3 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.0 p0.3 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.0 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.0 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.15 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.15 b0.15 | 0.71 | 83.57 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.3 b0.0 | 0.75 | 83.5 | 1092 | 460 |
| FLEURS | By attention, setting s0.5 p0.3 b0.15 | 0.71 | 83.57 | 1092 | 460 |

## What the service does

The engine shares sentences by attention when the model gives its attention back, which the OPUS-MT models of the default choice do: they are converted so that they return the attention of layer 4 of their decoder, averaged over its heads. NLLB-200 and M2M100 do not, and the engine shares their sentences by length. The engine was not measured by this study; [Segments and alignment](page:concepts/segments-and-alignment) shows one sentence translated both ways inside the engine.
