FROM python:3.12.16-slim
WORKDIR /app
RUN groupadd --gid 10001 linearml \
    && useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin linearml
RUN python -m pip install --no-cache-dir --upgrade "pip==26.3"
RUN python -m pip install --no-cache-dir "prefect==3.6.28" "fastapi==0.139.2"
COPY packages/core/src/linearml_core/prefect_server.py /app/prefect_server.py
USER 10001:10001
EXPOSE 4200
CMD ["python", "-m", "prefect_server", "--host", "0.0.0.0", "--port", "4200"]
