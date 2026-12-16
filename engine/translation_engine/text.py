"""Text helpers: cleaning, cutting long texts, spotting broken translations and sharing a
translated sentence among the segments it came from.

A timed segment is often half a sentence and translated alone it loses its sense, so
segments are joined into sentences and each segment gets back the words of the
translated sentence that come from its own words, in order. Which words come from where is
what the model looked at while it wrote each word (its attention). When the model cannot
say it, a segment gets the part that matches its share of the source text, cut at a comma
or a full stop when there is one nearby.
"""

import re
from collections import Counter
from dataclasses import dataclass
from typing import Any

import numpy as np

MAX_PIECE_CHARS = 220
SENTENCE_END = (".", "?", "!", "¿", "¡", "。", "？", "！", "…")
CLAUSE_END = (".", "?", "!", "…", ",", ";", ":")
SNAP_MIN_CHARS = 12
SNAP_SHARE = 0.35
CLAUSE_BONUS = 0.15


@dataclass
class Translation:
    """A translated text. `reads` has one row per word of `text` and one column per word
    of the source, each value how much the model looked at that source word while it wrote
    that word; None when the words could not be matched."""

    text: str
    reads: Any = None


def clean(text: str) -> str:
    """Removes the noise machine-written text often carries: a few stray characters of
    another script in a Latin text, runs of punctuation and repeated spaces.

    :param text: The text.
    :returns: The cleaned text.
    """
    if not text:
        return ""
    cjk = r"[一-鿿぀-ヿ가-힯]"
    latin = r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñÀ-ÿ]"
    stray, letters = re.findall(cjk, text), re.findall(latin, text)
    if 0 < len(stray) < 5 and len(letters) > len(stray) * 4:
        text = re.sub(cjk, "", text)
    text = re.sub(r"([!?.,…])\1{2,}", r"\1\1", text)
    return re.sub(r"\s+", " ", text).strip()


def looks_broken(source: str, translated: str) -> bool:
    """Whether a translation looks like the loops or debris a model produces when it fails.

    A repetition the source already has is the speaker's, not the model's: a source that
    repeats a word or a syllable ("bla bla bla bla bla") is translated with the same
    repetition, and that translation is only broken when it is empty or far too long.

    :param source: The source text.
    :param translated: The translation.
    :returns: Whether it looks broken.
    """
    if not translated or not translated.strip():
        return True
    if source and len(translated) > len(source) * 8 + 32:
        return True
    if source and repeats_itself(source):
        return False
    return repeats_itself(translated)


def repeats_itself(text: str) -> bool:
    """Whether a text repeats a character, a word, a phrase or a syllable the way a model
    in a loop does.

    :param text: The text.
    :returns: Whether it repeats itself.
    """
    lower = text.lower()
    if re.search(r"(.)\1{7,}", lower) or re.search(r"\b(\w{3,})\b(?:\s+\1\b){4,}", lower):
        return True
    tokens = re.findall(r"\w+", lower)
    if len(tokens) >= 12 and len(set(tokens)) <= len(tokens) / 4:
        trigrams = Counter(" ".join(tokens[index:index + 3]) for index in range(len(tokens) - 2))
        if trigrams and max(trigrams.values()) >= 4:
            return True
    for word in re.findall(r"[a-záéíóúüñç]{8,}", lower):
        for size in range(3, min(7, len(word) // 2) + 1):
            repeats = word.count(word[:size])
            if repeats >= 3 and repeats * size >= len(word) * 0.8:
                return True
    return False


def split_long(text: str, limit: int = MAX_PIECE_CHARS) -> list[str]:
    """Pieces of at most `limit` characters, of similar length, that together hold the
    whole text: cut after a sentence end, else after a comma, else at a space.

    :param text: The text.
    :param limit: Longest piece.
    :returns: The pieces.
    """
    pieces: list[str] = []
    rest = text.strip()
    while len(rest) > limit:
        target = len(rest) / -(-len(rest) // limit)
        window = rest[:limit + 1]
        cut = limit
        for pattern in (r"[.?!…;:。？！]\s", r",\s", r"\s"):
            ends = [match.end() for match in re.finditer(pattern, window) if match.end() >= target * 0.5]
            if ends:
                cut = min(ends, key=lambda end: abs(end - target))
                break
        pieces.append(rest[:cut].strip())
        rest = rest[cut:].strip()
    if rest:
        pieces.append(rest)
    return pieces


def join(parts: list[Translation]) -> Translation:
    """The translation of a text that was translated in pieces.

    :param parts: The translations of the pieces, in order.
    :returns: The whole translation, with its reads when every piece has them.
    """
    text = " ".join(part.text.strip() for part in parts).strip()
    if len(parts) == 1:
        return Translation(text, parts[0].reads)
    if any(part.reads is None for part in parts):
        return Translation(text)
    reads = np.zeros((sum(part.reads.shape[0] for part in parts), sum(part.reads.shape[1] for part in parts)), dtype=np.float32)
    row = column = 0
    for part in parts:
        rows, columns = part.reads.shape
        reads[row:row + rows, column:column + columns] = part.reads
        row, column = row + rows, column + columns
    return Translation(text, reads)


def _split_tokens(tokens: list[str], weights: list[int]) -> list[str]:
    """Shares the tokens among consecutive pieces, each close to its share of characters,
    moving a cut to a nearby clause end when there is one."""
    count = len(weights)
    if count == 1:
        return [" ".join(tokens)]
    ends, position = [], 0
    for token in tokens:
        position += len(token) + 1
        ends.append(position)
    total_chars, total_weight = ends[-1], sum(weights)
    cuts, previous, accumulated = [], 0, 0
    for index in range(count - 1):
        accumulated += weights[index]
        low, high = previous + 1, len(tokens) - (count - 1 - index)
        if high < low:
            cuts.append(min(low, len(tokens)))
            previous = cuts[-1]
            continue
        target = total_chars * accumulated / total_weight
        candidates = range(low, high + 1)
        cut = min(candidates, key=lambda size: abs(ends[size - 1] - target))
        reach = max(SNAP_MIN_CHARS, SNAP_SHARE * total_chars * weights[index] / total_weight)
        at_clause_end = [size for size in candidates if tokens[size - 1].endswith(CLAUSE_END) and abs(ends[size - 1] - target) <= reach]
        if at_clause_end:
            cut = min(at_clause_end, key=lambda size: abs(ends[size - 1] - target))
        cuts.append(cut)
        previous = cut
    bounds = [0] + cuts + [len(tokens)]
    return [" ".join(tokens[start:end]) for start, end in zip(bounds, bounds[1:])]


def _split_by_reads(tokens: list[str], reads: Any, sizes: list[int]) -> list[str] | None:
    """Shares the tokens so that each word goes, as far as the order allows, to the segment
    whose source words the model looked at while writing it; a dynamic programme over the
    cut positions. None when the reads do not fit."""
    count, total = len(sizes), len(tokens)
    if reads is None or count < 2 or total < count or reads.shape != (total, sum(sizes)) or min(sizes) < 1:
        return None
    bounds = np.cumsum([0] + sizes)
    mass = np.stack([reads[:, start:end].sum(axis=1) for start, end in zip(bounds, bounds[1:])], axis=1)
    mass = mass / np.maximum(mass.sum(axis=1, keepdims=True), 1e-9)
    prefix = np.vstack([np.zeros((1, count), dtype=mass.dtype), np.cumsum(mass, axis=0)])
    bonus = np.zeros(total + 1, dtype=mass.dtype)
    for position, token in enumerate(tokens[:-1], start=1):
        if token.endswith(CLAUSE_END):
            bonus[position] = CLAUSE_BONUS
    worst = -1e9
    positions = np.arange(total + 1)
    best = np.full((count, total + 1), worst, dtype=np.float64)
    came_from = np.zeros((count, total + 1), dtype=np.int64)
    best[0, 1:] = prefix[1:, 0]
    for index in range(1, count):
        opening = best[index - 1] + bonus - prefix[:, index]
        opening[:index] = worst
        leading = np.maximum.accumulate(opening)
        leader = np.maximum.accumulate(np.where(opening == leading, positions, 0))
        best[index, index + 1:] = prefix[index + 1:, index] + leading[index:-1]
        came_from[index, index + 1:] = leader[index:-1]
    cuts = [total]
    for index in range(count - 1, 0, -1):
        cuts.append(int(came_from[index, cuts[-1]]))
    cuts.append(0)
    cuts.reverse()
    return [" ".join(tokens[start:end]) for start, end in zip(cuts, cuts[1:])]


def distribute(translated: str, sources: list[str], reads: Any = None) -> list[str]:
    """Gives each source segment its part of the translation of the sentence they form,
    in order and without losing a word.

    :param translated: The translation of the sentence.
    :param sources: The source text of each segment.
    :param reads: Where each translated word comes from, if known.
    :returns: One text per segment; empty for segments without source text.
    """
    count = len(sources)
    if count == 0:
        return []
    tokens = (translated or "").split()
    if not tokens:
        return [""] * count
    with_text = [index for index, text in enumerate(sources) if (text or "").strip()] or list(range(count))
    weights = [len((sources[index] or "").strip()) or 1 for index in with_text]
    sizes = [len((sources[index] or "").split()) for index in with_text]
    pieces = _split_by_reads(tokens, reads, sizes) or _split_tokens(tokens, weights)
    result = [""] * count
    for index, piece in zip(with_text, pieces):
        result[index] = piece
    return result
