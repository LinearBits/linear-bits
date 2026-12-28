FROM python:3.12.16-slim AS base

RUN python -m pip install --no-cache-dir --upgrade 'pip==26.3'

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    LINEAR_ML_ENVIRONMENT=production \
    LINEAR_ML_HUB__ENVIRONMENT=production \
    PATH="/app/.venv/bin:$PATH"

RUN groupadd --system --gid 10001 linearml \
    && useradd --system --uid 10001 --gid linearml --create-home linearml

WORKDIR /app
FROM base AS builder
COPY --from=ghcr.io/astral-sh/uv:0.13.6 /uv /bin/uv
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/hub/pyproject.toml services/hub/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
RUN uv sync --frozen --no-dev --no-editable --package linearml-hub --no-install-workspace
COPY packages/core packages/core
COPY services/hub services/hub
RUN uv sync --frozen --no-dev --no-editable --package linearml-hub

FROM base AS runtime
ENV LINEAR_ML_HUB__HOST=0.0.0.0
COPY --from=builder /app/.venv /app/.venv
USER 10001:10001
EXPOSE 8088
HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=10s \
  CMD python -c "import os, urllib.request as u; port = os.environ.get('PORT') or os.environ.get('LINEAR_ML_HUB__PORT') or '8088'; u.urlopen(f'http://127.0.0.1:{port}/readyz', timeout=3)"

CMD ["sh", "-c", "exec uvicorn linearml_hub.app:create_app --factory --host ${LINEAR_ML_HUB__HOST:-0.0.0.0} --port ${PORT:-${LINEAR_ML_HUB__PORT:-8088}}"]
