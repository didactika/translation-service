"""Joining timed segments into sentences before they are translated.

A new sentence starts after a pause, after the end of a sentence, or when the sentence
would grow past the longest piece; sentences too short to translate well are merged into
a neighbour.
"""

from .text import MAX_PIECE_CHARS, SENTENCE_END, clean

MAX_GAP_MS = 800
MIN_SENTENCE_CHARS = 15


def group(segments: list[dict]) -> tuple[list[list[int]], list[str]]:
    """Groups segments into sentences.

    :param segments: Segments with `start_ms`, `end_ms` and `text`, in order.
    :returns: The indices of the segments of each sentence, and the cleaned text of each segment.
    """
    if not segments:
        return [], []
    texts = [clean(str(segment.get("text") or "")) for segment in segments]
    groups: list[list[int]] = []
    current, length = [0], len(texts[0])
    for index in range(1, len(segments)):
        previous = segments[index - 1]
        gap = segments[index].get("start_ms", 0) - previous.get("end_ms", 0)
        new = gap > MAX_GAP_MS or texts[index - 1].endswith(SENTENCE_END) or length + 1 + len(texts[index]) > MAX_PIECE_CHARS
        if new:
            groups.append(current)
            current, length = [index], len(texts[index])
        else:
            current.append(index)
            length += 1 + len(texts[index])
    groups.append(current)
    return _merge_short(groups, texts), texts


def _merge_short(groups: list[list[int]], texts: list[str]) -> list[list[int]]:
    """Merges sentences shorter than MIN_SENTENCE_CHARS into the next one, or the previous
    one at the end."""
    def size(indices: list[int]) -> int:
        return len(" ".join(texts[index] for index in indices if texts[index]))

    position = 0
    while position < len(groups) and len(groups) > 1:
        if size(groups[position]) >= MIN_SENTENCE_CHARS:
            position += 1
        elif position < len(groups) - 1:
            groups[position + 1] = groups[position] + groups[position + 1]
            del groups[position]
        else:
            groups[position - 1] = groups[position - 1] + groups[position]
            del groups[position]
            position -= 1
    return groups
