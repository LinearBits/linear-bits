# syntax=docker/dockerfile:1
FROM python:3.12.16-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

FROM base AS builder

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_NO_CACHE=1 \
    UV_PYTHON_DOWNLOADS=never

COPY --from=ghcr.io/astral-sh/uv:0.13.6 /uv /bin/uv
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/hub/pyproject.toml services/hub/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
RUN uv sync --frozen --no-dev --no-editable --package linearml-gateway --no-install-workspace
COPY packages/core packages/core
COPY services/gateway services/gateway
COPY services/pad services/pad
COPY services/resume services/resume
RUN uv sync --frozen --no-dev --no-editable --package linearml-gateway

FROM base AS runtime

ARG SHIP_BUILD_ID=unknown
ENV HOME=/home/linearml \
    HOST=0.0.0.0 \
    PORT=8088 \
    LINEAR_ML_ENVIRONMENT=production \
    RESUME_PARSER_ENVIRONMENT=production \
    RESUME_PARSER_LLM_CONFIG_PATH=/app/services/resume/.runtime/llm-configs.json \
    LINEAR_ML_GATEWAY_SERVICES=pad,resume

RUN groupadd --gid 10001 linearml \
    && useradd --uid 10001 --gid 10001 --create-home \
         --home-dir /home/linearml --shell /usr/sbin/nologin linearml \
    && mkdir -p /app/services/resume/.runtime \
    && chown 10001:10001 /app/services/resume/.runtime
COPY --from=builder /app/.venv /app/.venv
RUN printf '%s\n' "$SHIP_BUILD_ID" > /app/release-id && chmod 0444 /app/release-id

USER 10001:10001
EXPOSE 8088
HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=30s \
  CMD python -c "import os, urllib.request as u; port = os.environ.get('PORT') or '8088'; u.urlopen(f'http://127.0.0.1:{port}/readyz', timeout=4)"
CMD ["linear-ml-gateway"]
