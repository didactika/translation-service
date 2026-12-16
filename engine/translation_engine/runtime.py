"""How the process allocates memory, set before any model is loaded.

CTranslate2 runs every translation on threads of its own, a team per slot and per model.
Left to their defaults, two allocators keep what those threads freed instead of giving it
back, and the engine grows towards the sum of the peaks of every thread:

- glibc gives each thread that allocates an arena of its own, up to eight per core, and
  the memory of a batch freed in one arena is not reused by a batch in another;
- Intel MKL, inside CTranslate2, keeps the buffers each thread freed for that thread.

Two arenas and the buffers of MKL given back cut the peak of the engine by 30 to 40 %
at the same speed (see the study of efficiency in the documentation). A value already set
in the environment is left as it is.
"""

import ctypes
import ctypes.util
import os

ARENA_MAX = 2
"""Arenas of glibc for the whole process."""
M_ARENA_MAX = -8
"""The `mallopt` parameter of glibc for the most arenas."""


def tune_memory(environ: os._Environ | dict[str, str] = os.environ) -> dict[str, str]:
    """Bounds the arenas of glibc and stops MKL from keeping freed buffers, unless the
    environment already says otherwise. Must run before CTranslate2 is imported and before
    any thread starts.

    :param environ: The environment to read and complete.
    :returns: The values in use, for the log.
    """
    environ.setdefault("MKL_DISABLE_FAST_MM", "1")
    arenas = environ.get("MALLOC_ARENA_MAX", "").strip()
    if not arenas:
        arenas = str(ARENA_MAX)
        library = ctypes.util.find_library("c")
        try:
            if not library or ctypes.CDLL(library).mallopt(M_ARENA_MAX, ARENA_MAX) != 1:
                arenas = "default"
        except (OSError, AttributeError):
            arenas = "default"
    return {"MALLOC_ARENA_MAX": arenas, "MKL_DISABLE_FAST_MM": environ["MKL_DISABLE_FAST_MM"]}
