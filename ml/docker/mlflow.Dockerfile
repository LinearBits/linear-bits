# MLflow tracking server for the hub: Postgres backend store (hub-postgres) +
# S3 (MinIO) artifact store.
FROM python:3.12.16-slim

RUN python -m pip install --no-cache-dir --upgrade 'pip==26.3'

RUN pip install --no-cache-dir \
    mlflow==3.18.0 \
    boto3==1.35.99 \
    psycopg2-binary==2.9.10 \
    && groupadd --system --gid 10001 linearml \
    && useradd --system --uid 10001 --gid linearml --create-home linearml

ENV MLFLOW_SERVER_ALLOWED_HOSTS="mlflow,mlflow:5000,localhost,localhost:*,127.0.0.1,127.0.0.1:*"

USER 10001:10001
EXPOSE 5000
CMD ["sh", "-c", "test -n \"$MLFLOW_BACKEND_STORE_URI\" || { echo 'MLFLOW_BACKEND_STORE_URI is required' >&2; exit 1; }; exec mlflow server --host 0.0.0.0 --port 5000 --backend-store-uri \"$MLFLOW_BACKEND_STORE_URI\" --artifacts-destination \"${MLFLOW_ARTIFACTS_DESTINATION:-s3://mlflow/}\" --serve-artifacts"]
