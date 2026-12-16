import numpy as np

from translation_engine.sentences import group
from translation_engine.text import Translation, clean, distribute, join, looks_broken, split_long


def test_clean_removes_stray_characters_and_runs_of_punctuation():
    assert clean("Hola  mundo!!!! qué tal") == "Hola mundo!! qué tal"
    assert clean("Hola 世 mundo, esto es una frase larga") == "Hola mundo, esto es una frase larga"


def test_loops_and_debris_look_broken_and_normal_text_does_not():
    assert looks_broken("hello", "")
    assert looks_broken("a short sentence", "again " * 12)
    assert looks_broken("hi", "x" * 100)
    assert looks_broken("word", "aaaaaaaaaaaa")
    assert not looks_broken("Good morning, everyone.", "Buenos días a todos.")


def test_long_texts_are_cut_at_sentence_ends_into_similar_pieces():
    text = ("This is the first sentence of the text. " * 8).strip()
    pieces = split_long(text, 120)
    assert all(len(piece) <= 120 for piece in pieces)
    assert " ".join(pieces) == text
    assert all(piece.endswith(".") for piece in pieces[:-1])


def test_join_puts_the_reads_of_the_pieces_on_the_diagonal():
    joined = join([Translation("a b", np.eye(2, dtype=np.float32)), Translation("c", np.eye(1, dtype=np.float32))])
    assert joined.text == "a b c"
    assert joined.reads.shape == (3, 3) and joined.reads[2, 2] == 1


def test_each_segment_gets_the_words_that_come_from_its_own_words():
    sources = ["the cat", "sleeps on the sofa"]
    reads = np.zeros((6, 6), dtype=np.float32)
    for row, column in enumerate([0, 1, 2, 3, 4, 5]):
        reads[row, column] = 1
    assert distribute("el gato duerme en el sofá", sources, reads) == ["el gato", "duerme en el sofá"]


def test_without_reads_segments_get_their_share_and_no_word_is_lost():
    pieces = distribute("uno dos tres cuatro cinco seis", ["one two three", "four five six"])
    assert " ".join(pieces) == "uno dos tres cuatro cinco seis"
    assert pieces == ["uno dos tres", "cuatro cinco seis"]


def test_segments_are_joined_into_sentences_by_pauses_and_sentence_ends():
    segments = [
        {"start_ms": 0, "end_ms": 1000, "text": "Good morning everyone,"},
        {"start_ms": 1100, "end_ms": 2000, "text": "welcome to the course."},
        {"start_ms": 5000, "end_ms": 6000, "text": "Today we start with the basics"},
        {"start_ms": 6100, "end_ms": 7000, "text": "of the subject."},
    ]
    groups, texts = group(segments)
    assert groups == [[0, 1], [2, 3]]
    assert texts[1] == "welcome to the course."


def test_a_sentence_too_short_is_merged_into_its_neighbour():
    segments = [{"start_ms": 0, "end_ms": 500, "text": "Yes."}, {"start_ms": 2000, "end_ms": 4000, "text": "That is the right answer to the question."}]
    groups, _texts = group(segments)
    assert groups == [[0, 1]]


def test_a_repetition_the_source_already_has_is_not_broken():
    source = "a las decisiones de bla bla bla bla bla bla bla bla."
    assert not looks_broken(source, "alle decisioni di bla bla bla bla bla bla bla bla.")
    assert looks_broken(source, "")
    assert looks_broken("tamaño y textura, pero bueno", "bed bed bed bed bed bed bed bed")
