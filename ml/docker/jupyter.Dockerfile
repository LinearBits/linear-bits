# JupyterLab workbench for the hub: the shared core + its `workbench` extra
# (JupyterLab, matplotlib, seaborn). Mount the repo and open notebooks/.
FROM python:3.12.16-slim

RUN python -m pip install --no-cache-dir --upgrade 'pip==26.3'

ENV PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PATH="/app/.venv/bin:$PATH"

RUN apt-get update && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir 'uv==0.11.16' \
    && groupadd --system --gid 10001 linearml \
    && useradd --system --uid 10001 --gid linearml --create-home linearml

WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY packages/core/README.md packages/core/README.md
COPY services/hub/pyproject.toml services/hub/pyproject.toml
COPY services/hub/README.md services/hub/README.md
COPY services/pad/pyproject.toml services/pad/pyproject.toml
COPY services/gateway/pyproject.toml services/gateway/pyproject.toml
COPY services/gateway/README.md services/gateway/README.md
COPY services/resume/pyproject.toml services/resume/pyproject.toml
COPY services/news/pyproject.toml services/news/pyproject.toml
COPY services/voice/pyproject.toml services/voice/pyproject.toml
COPY packages/core packages/core
RUN uv sync --frozen --no-dev --package linearml-core --extra workbench \
    && mkdir -p /app/notebooks \
    && chown -R linearml:linearml /app

USER 10001:10001
EXPOSE 8888
CMD ["sh", "-c", "test -n \"$JUPYTER_TOKEN\" || { echo 'JUPYTER_TOKEN is required' >&2; exit 1; }; exec jupyter lab --ip=0.0.0.0 --port=8888 --no-browser --ServerApp.token=\"$JUPYTER_TOKEN\" --ServerApp.root_dir=/app/notebooks"]
