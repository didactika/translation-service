"""Translation engine of translation-service: translates texts and timed segments.

It is called only by the control plane of the service, over the internal network, with a
token. Each call names one source language and one target language; the control plane
splits a request with several source languages into one call per language.
"""

__version__ = "1.0.0"
