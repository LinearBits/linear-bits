# Linear Resume Parser API (FastAPI).
# BUILD FROM THE WORKSPACE ROOT (uv.lock in context):
#   docker build -f services/resume/Dockerfile -t linearml-resume .
FROM python:3.12.16-slim AS base

RUN python -m pip install --no-cache-dir --upgrade 'pip==26.3'

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PATH="/app/.venv/bin:$PATH" \
    HOME=/home/linearml \
    HOST=0.0.0.0 \
    PORT=8091

RUN groupadd --gid 10001 linearml \
    && useradd --uid 10001 --gid 10001 --create-home \
        --home-dir /home/linearml --shell /usr/sbin/nologin linearml

WORKDIR /app

FROM base AS builder

RUN pip install --no-cache-dir 'uv==0.13.6'

# Cacheable dependency layer (all member manifests for a coherent --frozen sync).
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/hub/pyproject.toml services/hub/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
RUN uv sync --frozen --no-dev --no-editable --package linearml-resume --no-install-workspace
COPY packages/core packages/core
COPY services/resume services/resume
RUN uv sync --frozen --no-dev --no-editable --package linearml-resume

FROM base AS runtime

ENV LINEAR_ML_ENVIRONMENT=production \
    RESUME_PARSER_ENVIRONMENT=production \
    RESUME_PARSER_LLM_CONFIG_PATH=/app/services/resume/.runtime/llm-configs.json

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/.venv /app/.venv
RUN install -d -o 10001 -g 10001 /app/services/resume/.runtime

USER 10001:10001

EXPOSE 8091
HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=15s \
  CMD python -c "import os, urllib.request as u; port = os.environ.get('PORT') or '8091'; u.urlopen(f'http://127.0.0.1:{port}/healthz', timeout=3)"
# Railway injects PORT; fall back to 8091 for local/compose runs.
CMD ["sh", "-c", "exec uvicorn linearml_resume.main:app --host 0.0.0.0 --port ${PORT:-8091}"]
