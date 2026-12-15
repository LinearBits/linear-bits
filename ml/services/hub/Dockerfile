FROM python:3.12.16-slim AS runtime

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
COPY --from=ghcr.io/astral-sh/uv:0.11.16 /uv /uvx /bin/
COPY pyproject.toml uv.lock ./
COPY packages/core packages/core
COPY services/hub services/hub
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
RUN uv sync --frozen --package linearml-hub --no-dev \
    && chown -R linearml:linearml /app

USER 10001:10001
EXPOSE 8088
HEALTHCHECK --interval=15s --timeout=5s --retries=5 --start-period=10s \
  CMD python -c "import urllib.request as u; u.urlopen('http://localhost:8088/readyz', timeout=3)"

CMD ["linear-ml-hub"]
