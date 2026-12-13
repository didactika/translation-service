# syntax=docker/dockerfile:1.7

FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /engine

FROM base AS test
COPY requirements-test.txt ./
RUN pip install --no-cache-dir -r requirements-test.txt
COPY translation_engine ./translation_engine
COPY tests ./tests
CMD ["python", "-m", "pytest", "-q", "tests"]

FROM base AS convert
COPY requirements.txt requirements-convert.txt ./
RUN pip install --no-cache-dir -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu -r requirements-convert.txt
COPY translation_engine ./translation_engine
ARG ROUTES_FILE=""
ARG ENGINE_MODEL=""
ARG ENGINE_LANGUAGES=""
ENV MODEL_DIR=/models ROUTES_FILE=${ROUTES_FILE} ENGINE_MODEL=${ENGINE_MODEL} ENGINE_LANGUAGES=${ENGINE_LANGUAGES}
RUN python -m translation_engine convert

FROM base AS runtime-base
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 1000 --create-home engine
COPY --chown=engine:engine translation_engine ./translation_engine
USER engine
ENV MODEL_DIR=/models
EXPOSE 8091
HEALTHCHECK --interval=30s --timeout=5s --start-period=300s CMD python -c "import urllib.request,os,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('ENGINE_PORT','8091')+'/engine/v1/health').status==200 else 1)"
CMD ["python", "-m", "translation_engine"]

FROM runtime-base AS runtime
ARG ENGINE_MODEL=""
ARG ENGINE_LANGUAGES=""
ENV ENGINE_MODEL=${ENGINE_MODEL} ENGINE_LANGUAGES=${ENGINE_LANGUAGES}
COPY --from=convert --chown=engine:engine /models /models
