-- Hub-owned Postgres bootstrap (runs automatically on first container start).
-- This database is the ML hub's OWN state — MLflow's backend store and Prefect's
-- orchestration DB. It is entirely separate from the linear-pad and ERP
-- application databases (which the hub only reads from for training).

CREATE DATABASE mlflow;
CREATE DATABASE prefect;
