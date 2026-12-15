# Contributing

## Set up the workspace

Prerequisites are Python 3.12, `uv`, and `make`. Docker Compose is optional
(fallback for MinIO / Label Studio / SQL-backed MLflow). See
[docs/local-native.md](docs/local-native.md).

```bash
uv sync --all-packages
cp .env.example .env
make sync-native          # MLflow, Prefect, DVC, Evidently, Optuna
make native-hub           # file-backed mlops + control plane
make ci
```

Replace the development credential placeholders in `.env` before starting
native or Compose stacks. Never commit `.env`, datasets containing personal
information, trained artifacts containing source records, or provider
credentials.

## Make a focused change

- Keep shared infrastructure in `packages/core` and application-specific behavior
  in its `services/<name>` package.
- Follow [the service guide](docs/adding-a-service.md) when adding a deployable
  service and preserve the documented health/readiness contract.
- Add or update tests with behavior changes; `make test` runs every package's
  tests. A change to `packages/core` can break the ERP service in
  `linear-erp-oss/ml`, which installs this package from source, so run its tests too.
- Update public contracts and deployment documentation in the same pull request.
- Report security-sensitive findings through [SECURITY.md](SECURITY.md), not a
  public issue.

## Before opening a pull request

Run the repository gate:

```bash
make ci
```

For Compose-only changes, also render the complete configuration with explicit
local credentials:

```bash
docker compose config -q
```

Describe the affected applications, migration or compatibility impact, tests
run, model/data provenance changes, and rollback plan. Keep unrelated formatting
or generated-file churn out of the pull request.
