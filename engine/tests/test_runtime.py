import sys

import pytest

from translation_engine.runtime import ARENA_MAX, tune_memory


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="the arenas of glibc exist on Linux only")
def test_the_allocators_are_bounded_unless_the_environment_says_otherwise():
    environ: dict[str, str] = {}
    assert tune_memory(environ) == {"MALLOC_ARENA_MAX": str(ARENA_MAX), "MKL_DISABLE_FAST_MM": "1"}
    assert environ == {"MKL_DISABLE_FAST_MM": "1"}


def test_values_already_in_the_environment_are_kept():
    environ = {"MALLOC_ARENA_MAX": "4", "MKL_DISABLE_FAST_MM": "0"}
    assert tune_memory(environ) == {"MALLOC_ARENA_MAX": "4", "MKL_DISABLE_FAST_MM": "0"}
    assert environ == {"MALLOC_ARENA_MAX": "4", "MKL_DISABLE_FAST_MM": "0"}
