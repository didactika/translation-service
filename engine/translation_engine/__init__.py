"""Translation engine of translation-service: translates texts and timed segments.

It is called only by the control plane of the service, over the internal network, with a
token. Each call names one source language and one target language; the control plane
splits a request with several source languages into one call per language.

CTranslate2 gets its threads from the plan explicitly; every library the plan gives no
threads to (the tokenizers, the BLAS of NumPy, OpenMP left to itself) runs on one thread.
That is set here, before any of them is imported, so that nothing starts one thread per
core of the host behind the plan; a value set in the environment wins.
"""

import os

__version__ = "1.0.0"

SINGLE_THREADED = {"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "TOKENIZERS_PARALLELISM": "false", "RAYON_NUM_THREADS": "1"}
"""Libraries the plan gives no threads to, kept on one thread."""

for _name, _value in SINGLE_THREADED.items():
    os.environ.setdefault(_name, _value)
