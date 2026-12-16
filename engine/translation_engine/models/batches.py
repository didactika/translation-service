"""Batches of a call, translated one after another.

A CTranslate2 translator keeps one team of threads per translation that may run at once
(`inter_threads`, the slots) and runs the batches of one call on every team that is free.
Each model has its own teams, so two calls on two models would each take the teams of
their model and the engine would run more threads than the slots have. The engine
therefore cuts the texts of a call into batches itself, shortest first so that each batch
holds texts of similar length, and hands them over one at a time: a call never uses more
than one team, and the slots bound the threads of the whole engine.
"""


def by_length(tokens: list[list[str]], max_tokens: int) -> list[list[int]]:
    """The positions of the texts, sorted by length and cut into batches of at most
    `max_tokens` tokens, counted as CTranslate2 counts them; a text longer than that is a
    batch of its own.

    :param tokens: The tokens of every text.
    :param max_tokens: Most tokens in a batch.
    :returns: The positions of the texts of each batch.
    """
    batches: list[list[int]] = []
    current: list[int] = []
    size = 0
    for index in sorted(range(len(tokens)), key=lambda position: len(tokens[position])):
        length = max(1, len(tokens[index]))
        if current and size + length > max_tokens:
            batches.append(current)
            current, size = [], 0
        current.append(index)
        size += length
    if current:
        batches.append(current)
    return batches


def translate_in_turn(translator, tokens: list[list[str]], max_tokens: int, target_prefix: list[list[str]] | None = None, **options) -> list:
    """Translates the batches of a call one after another, each as one job of the translator.

    :param translator: The CTranslate2 translator.
    :param tokens: The tokens of every text.
    :param max_tokens: Most tokens in a batch.
    :param target_prefix: The first tokens of each translation, if any.
    :param options: Options of `translate_batch`.
    :returns: The result of every text, in the order of `tokens`.
    """
    results: list = [None] * len(tokens)
    for batch in by_length(tokens, max_tokens):
        prefix = {"target_prefix": [target_prefix[index] for index in batch]} if target_prefix is not None else {}
        found = translator.translate_batch([tokens[index] for index in batch], max_batch_size=0, **prefix, **options)
        for index, result in zip(batch, found):
            results[index] = result
    return results
