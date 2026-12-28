# syntax=docker/dockerfile:1
FROM python:3.12.16-slim AS builder

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_NO_CACHE=1 \
    UV_PYTHON_DOWNLOADS=never

WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:0.13.6 /uv /bin/uv
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/hub/pyproject.toml services/hub/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
RUN uv sync --frozen --no-dev --no-editable --package linearml-pad --no-install-workspace
COPY packages/core packages/core
COPY services/pad services/pad
RUN uv sync --frozen --no-dev --no-editable --package linearml-pad

FROM python:3.12.16-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    HOME=/home/linearml \
    LINEAR_ML_ENVIRONMENT=production

WORKDIR /app

RUN groupadd --gid 10001 linearml \
    && useradd --uid 10001 --gid 10001 --create-home \
         --home-dir /home/linearml --shell /usr/sbin/nologin linearml
COPY --from=builder /app/.venv /app/.venv

USER 10001:10001
EXPOSE 8092
HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=10s \
  CMD python -c "import os, urllib.request as u; port = os.environ.get('PORT') or '8092'; u.urlopen(f'http://127.0.0.1:{port}/healthz', timeout=3)"
CMD ["sh", "-c", "exec linear-ml-pad serve --host 0.0.0.0 --port ${PORT:-8092}"]
