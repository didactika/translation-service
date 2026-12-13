---
title: Routes
summary: Whether translating straight or in two steps through a third language gives better translations with the two OPUS-MT models, with the full table of the 20 directions, what was concluded and what was not.
order: 30
---

The default model of the service is a pair of OPUS-MT models. Between some languages both models can translate, and any pair can also be translated in two steps, through a third language: Spanish into English, then English into Portuguese, instead of Spanish into Portuguese at once. This page gives the study that compared those *routes*.

## What was measured

| Condition | Value |
|---|---|
| Models | The two OPUS-MT tc-bible-big models of the service: `to_romance`, from German, English, French, Portuguese and Spanish into the Romance languages, and `from_romance`, from the Romance languages into German, English, French, Portuguese and Spanish |
| Sentences | 400 sentences per direction of the FLoRes-200 test set, with their human translations |
| Machine | The test machine of the study, an Intel Core i9-14900KF without a graphics card |
| Directions | The 20 ordered pairs of English, Spanish, French, Italian and Portuguese |
| Routes | Each direction straight with each model that covers it, and in two steps through each of the other three languages |
| Measures | chrF++ and BLEU of every route; COMET of some routes; the seconds each route took for the 400 sentences |

The *leader* of a direction is the route with the highest chrF++. For every other route, the study drew the sentences again at random 1,000 times and counted the share of draws in which that route got more chrF++ per sentence than the leader. A share near 0 means the route almost never beat the leader; the higher the share, the closer the route is to the leader. It is not a share of sentences.

COMET, the score of a model trained on human judgements, was computed only for the straight routes of the directions both models cover, and for the leader where a two-step route leads. The comparison of routes therefore rests on chrF++, which measures how many characters and words of a translation match the human one.

## The result by direction

| Direction | Model the engine uses | Best straight route (chrF++) | Best two-step route (chrF++) | Highest chrF++ | Lead of the two-step route |
|---|---|---|---|---|---|
| es → pt | `to_romance` | `to_romance`, 53.25 | through English, 53.66 | two steps, through English | 0.41 |
| es → fr | `to_romance` | `to_romance`, 55.34 | through English, 55.09 | straight | — |
| es → it | `to_romance` | `to_romance`, 49.96 | through French, 50.12 | two steps, through French | 0.16 |
| es → en | `from_romance` | `from_romance`, 56.29 | through Portuguese, 55.42 | straight | — |
| pt → es | `to_romance` | `to_romance`, 50.87 | through French, 50.25 | straight | — |
| pt → fr | `to_romance` | `to_romance`, 62.99 | through English, 62.53 | straight | — |
| pt → it | `to_romance` | `to_romance`, 53.83 | through Spanish, 53.58 | straight | — |
| pt → en | `from_romance` | `from_romance`, 69.7 | through Spanish, 68.04 | straight | — |
| fr → es | `from_romance` | `to_romance`, 50.48 | through Italian, 49.93 | straight | — |
| fr → pt | `to_romance` | `to_romance`, 60.59 | through English, 60.51 | straight | — |
| fr → it | `to_romance` | `to_romance`, 54.53 | through Spanish, 54.13 | straight | — |
| fr → en | `from_romance` | `from_romance`, 66.33 | through Spanish, 64.05 | straight | — |
| it → es | `from_romance` | `from_romance`, 49.05 | through French, 49.18 | two steps, through French | 0.13 |
| it → pt | `from_romance` | `from_romance`, 55.21 | through English, 55.82 | two steps, through English | 0.61 |
| it → fr | `from_romance` | `from_romance`, 57.71 | through English, 57.63 | straight | — |
| it → en | `from_romance` | `from_romance`, 59.03 | through French, 57.78 | straight | — |
| en → es | `to_romance` | `to_romance`, 52.87 | through Portuguese, 51.88 | straight | — |
| en → pt | `to_romance` | `to_romance`, 69.62 | through Spanish, 67.78 | straight | — |
| en → fr | `to_romance` | `to_romance`, 69.47 | through Spanish, 67.11 | straight | — |
| en → it | `to_romance` | `to_romance`, 57.05 | through French, 56.02 | straight | — |

## What was concluded

- **In 16 of the 20 directions the best straight route had the highest chrF++.**
- **In 4 directions a route in two steps had the highest chrF++, by less than one point:** Spanish into Portuguese through English (53.66 against 53.25 straight), Spanish into Italian through French (50.12 against 49.96), Italian into Spanish through French (49.18 against 49.05) and Italian into Portuguese through English (55.82 against 55.21). The study itself says that differences of less than one point are not conclusive.
- In those four directions COMET was computed for the two-step leader and for the best straight route. In each of them the COMET of the two-step route is the lower: 86.75 against 87.43, 86.42 against 86.71, 85.13 against 85.57 and 87.15 against 87.57.
- A two-step route translates every sentence twice.

## What was not concluded

- That translating in two steps is better in some directions. The margins are below one point of chrF++, and COMET was not computed for every route.
- Anything about other languages or other models: only the two OPUS-MT models and the five languages were measured.

## What the service does

The engine translates every pair with one model, straight; it has no two-step routes. With the default model it uses a fixed model for each direction, shown in the second column of the table above. That model is the best straight route of the study in 19 of the 20 directions. In French into Spanish the engine uses `from_romance`, whose chrF++ is 0.03 points below that of `to_romance` (50.45 against 50.48); its share of draws above the leader is 0.663, and its COMET is the higher of the two, 85.39 against 85.26.

## Every route

Every route of every direction, with its chrF++, BLEU and COMET, the seconds it took for the 400 sentences, its share of draws above the leader of its direction, and whether it is the leader. A dash in the COMET column means the study did not compute it for that route.

| Direction | Route | chrF++ | BLEU | COMET | Seconds for 400 sentences | Share of resamples above the leader | Leader |
|---|---|---|---|---|---|---|---|
| es → pt | Straight, `to_romance` | 53.25 | 25.91 | 87.43 | 29.2 | 0.257 |  |
| es → pt | Straight, `from_romance` | 52.96 | 25.42 | 87.32 | 29.8 | 0.052 |  |
| es → pt | Two steps, through English | 53.66 | 26.81 | 86.75 | 29.9 | — | yes |
| es → pt | Two steps, through Italian | 53.3 | 26.69 | 86.75 | 30.5 | 0.147 |  |
| es → pt | Two steps, through French | 53.59 | 27.19 | 86.88 | 57.4 | 0.325 |  |
| es → fr | Straight, `to_romance` | 55.34 | 28.23 | 84.55 | 62.8 | — | yes |
| es → fr | Straight, `from_romance` | 54.73 | 27.55 | 84.57 | 35.1 | 0.024 |  |
| es → fr | Two steps, through Italian | 54.16 | 27.31 | 83.96 | 33.4 | 0 |  |
| es → fr | Two steps, through Portuguese | 54.85 | 28 | 84.19 | 50 | 0.087 |  |
| es → fr | Two steps, through English | 55.09 | 28.5 | 84.16 | 44.8 | 0.401 |  |
| es → it | Straight, `to_romance` | 49.96 | 22.1 | 86.71 | 61.9 | 0.317 |  |
| es → it | Two steps, through Portuguese | 49.4 | 21.57 | 86.51 | 54.1 | 0.01 |  |
| es → it | Two steps, through French | 50.12 | 22.62 | 86.42 | 71.5 | — | yes |
| es → it | Two steps, through English | 49.9 | 22.44 | 86.21 | 67.9 | 0.201 |  |
| es → en | Straight, `from_romance` | 56.29 | 27.17 | 86.28 | 26.9 | — | yes |
| es → en | Two steps, through Portuguese | 55.42 | 26.36 | 85.87 | 23.5 | 0 |  |
| es → en | Two steps, through French | 55.19 | 26.54 | 85.83 | 28.2 | 0.001 |  |
| es → en | Two steps, through Italian | 55.31 | 26.38 | 85.63 | 41.9 | 0 |  |
| pt → es | Straight, `from_romance` | 50.61 | 24.67 | 85.97 | 28.4 | 0.128 |  |
| pt → es | Straight, `to_romance` | 50.87 | 24.85 | 85.88 | 54.3 | — | yes |
| pt → es | Two steps, through French | 50.25 | 24.79 | — | 28.7 | 0.008 |  |
| pt → es | Two steps, through Italian | 50.16 | 24.28 | — | 51.1 | 0.002 |  |
| pt → es | Two steps, through English | 50.2 | 24.03 | — | 31.5 | 0.001 |  |
| pt → fr | Straight, `to_romance` | 62.99 | 40.76 | 86.04 | 57.3 | — | yes |
| pt → fr | Straight, `from_romance` | 62.39 | 39.66 | 85.94 | 33.6 | 0.043 |  |
| pt → fr | Two steps, through Spanish | 62.12 | 39.84 | — | 54 | 0 |  |
| pt → fr | Two steps, through Italian | 61.68 | 38.79 | — | 31.4 | 0 |  |
| pt → fr | Two steps, through English | 62.53 | 40.28 | — | 44.7 | 0.319 |  |
| pt → it | Straight, `to_romance` | 53.83 | 27.02 | — | 54.6 | — | yes |
| pt → it | Two steps, through Spanish | 53.58 | 27.07 | — | 33.2 | 0.155 |  |
| pt → it | Two steps, through French | 53.17 | 26.21 | — | 57.2 | 0.009 |  |
| pt → it | Two steps, through English | 53.33 | 26.65 | — | 62 | 0.079 |  |
| pt → en | Straight, `from_romance` | 69.7 | 48.06 | — | 25.3 | — | yes |
| pt → en | Two steps, through Spanish | 68.04 | 45.87 | — | 22.7 | 0 |  |
| pt → en | Two steps, through French | 66.06 | 43.5 | — | 22.9 | 0 |  |
| pt → en | Two steps, through Italian | 66.37 | 43.87 | — | 43.8 | 0 |  |
| fr → es | Straight, `to_romance` | 50.48 | 24.2 | 85.26 | 48.8 | — | yes |
| fr → es | Straight, `from_romance` | 50.45 | 23.93 | 85.39 | 29.7 | 0.663 |  |
| fr → es | Two steps, through Portuguese | 49.82 | 23.52 | — | 25.9 | 0.01 |  |
| fr → es | Two steps, through Italian | 49.93 | 23.66 | — | 46.1 | 0.013 |  |
| fr → es | Two steps, through English | 49.84 | 23.73 | — | 28.8 | 0.025 |  |
| fr → pt | Straight, `to_romance` | 60.59 | 37.37 | 88.03 | 54.2 | — | yes |
| fr → pt | Straight, `from_romance` | 60.34 | 36.82 | 87.83 | 31.1 | 0.112 |  |
| fr → pt | Two steps, through Spanish | 59.76 | 36.52 | — | 46.9 | 0.001 |  |
| fr → pt | Two steps, through Italian | 59.37 | 35.98 | — | 26.7 | 0 |  |
| fr → pt | Two steps, through English | 60.51 | 37.34 | — | 37.6 | 0.409 |  |
| fr → it | Straight, `to_romance` | 54.53 | 27.94 | — | 53.7 | — | yes |
| fr → it | Two steps, through Spanish | 54.13 | 27.61 | — | 31.3 | 0.093 |  |
| fr → it | Two steps, through Portuguese | 53.73 | 27.09 | — | 57.5 | 0 |  |
| fr → it | Two steps, through English | 53.91 | 27.18 | — | 61.2 | 0.023 |  |
| fr → en | Straight, `from_romance` | 66.33 | 43.49 | — | 27.5 | — | yes |
| fr → en | Two steps, through Spanish | 64.05 | 40.63 | — | 23.1 | 0 |  |
| fr → en | Two steps, through Portuguese | 63.98 | 40.7 | — | 23.4 | 0 |  |
| fr → en | Two steps, through Italian | 63.69 | 40.05 | — | 40 | 0 |  |
| it → es | Straight, `from_romance` | 49.05 | 22.33 | 85.57 | 42.7 | 0.289 |  |
| it → es | Two steps, through Portuguese | 48.79 | 22.34 | — | 24.2 | 0.076 |  |
| it → es | Two steps, through French | 49.18 | 22.64 | 85.13 | 39.5 | — | yes |
| it → es | Two steps, through English | 49.01 | 22.47 | — | 36.1 | 0.461 |  |
| it → pt | Straight, `from_romance` | 55.21 | 28.94 | 87.57 | 38.5 | 0.071 |  |
| it → pt | Two steps, through Spanish | 55.14 | 29.1 | — | 47 | 0.018 |  |
| it → pt | Two steps, through French | 55.28 | 29.69 | — | 49.9 | 0.033 |  |
| it → pt | Two steps, through English | 55.82 | 30.54 | 87.15 | 45.2 | — | yes |
| it → fr | Straight, `from_romance` | 57.71 | 32.28 | — | 72.8 | — | yes |
| it → fr | Two steps, through Spanish | 57.03 | 31.87 | — | 47.8 | 0.011 |  |
| it → fr | Two steps, through Portuguese | 57.21 | 32.13 | — | 58.9 | 0.099 |  |
| it → fr | Two steps, through English | 57.63 | 32.47 | — | 71.3 | 0.401 |  |
| it → en | Straight, `from_romance` | 59.03 | 32.22 | — | 72 | — | yes |
| it → en | Two steps, through Spanish | 57.58 | 30.16 | — | 23.5 | 0 |  |
| it → en | Two steps, through Portuguese | 57.46 | 30.34 | — | 24.7 | 0 |  |
| it → en | Two steps, through French | 57.78 | 30.92 | — | 40.2 | 0 |  |
| en → es | Straight, `to_romance` | 52.87 | 26.88 | — | 28.2 | — | yes |
| en → es | Two steps, through Portuguese | 51.88 | 25.71 | — | 28.2 | 0 |  |
| en → es | Two steps, through Italian | 51.57 | 25.39 | — | 25.7 | 0 |  |
| en → es | Two steps, through French | 51.75 | 26 | — | 44.2 | 0 |  |
| en → pt | Straight, `to_romance` | 69.62 | 50.21 | — | 26.5 | — | yes |
| en → pt | Two steps, through Spanish | 67.78 | 47.54 | — | 46.3 | 0 |  |
| en → pt | Two steps, through Italian | 65.78 | 44.21 | — | 25.3 | 0 |  |
| en → pt | Two steps, through French | 66.12 | 45.06 | — | 41.4 | 0 |  |
| en → fr | Straight, `to_romance` | 69.47 | 49.76 | — | 39.6 | — | yes |
| en → fr | Two steps, through Spanish | 67.11 | 46.85 | — | 43 | 0 |  |
| en → fr | Two steps, through Italian | 66.07 | 44.92 | — | 29.6 | 0 |  |
| en → fr | Two steps, through Portuguese | 66.44 | 45.9 | — | 60.8 | 0 |  |
| en → it | Straight, `to_romance` | 57.05 | 30.71 | — | 36.6 | — | yes |
| en → it | Two steps, through Spanish | 55.83 | 29.32 | — | 34.8 | 0 |  |
| en → it | Two steps, through Portuguese | 55.96 | 29.65 | — | 50.8 | 0 |  |
| en → it | Two steps, through French | 56.02 | 29.45 | — | 49.1 | 0 |  |
