# linearml-core

Shared foundation for the LinearBits ML hub. This is currently the **only**
package under `packages/` — service-specific code lives in `services/*`.

## Modules

| Module | Role |
|---|---|
| `config` | `LINEAR_ML_*` settings (`artifact_root`, `api_key`, bind host/port) |
| `auth` | Bytes-safe API-key compare + production fail-closed helpers |
| `errors` | Canonical `{code,message}` detail helpers for FastAPI HTTPException |
| `logging` | JSON log formatter (`configure_json_logging` in production) |
| `contracts` | Strict `ServiceManifest` + `/manifest` route |
| `serving` | `/healthz` + `/readyz` routes and Sentry error monitoring |
| `metrics` | Minimal Prometheus `/metrics` middleware |
| `registry` | Versioned filesystem artifacts + `prune_old_versions` |
| `evaluation` | Time-split, baseline compare, calibration |
| `embeddings` | Embedding space IDs + process-wide SentenceTransformer cache |
| `tracking` | Best-effort MLflow catalog (filesystem still serves) |
| `monitoring` | Evidently / Pandera helpers (`linear-ml-monitor`) |
| `hpo` | Optuna study helpers |
| `model_zoo` | CPU-first classical variations (source only, used by `linear-erp-oss/ml`) |

## Install

```bash
uv sync --package linearml-core
# optional extras:
uv sync --package linearml-core --extra tracking --extra monitoring --extra hpo
uv sync --package linearml-core --extra workbench   # JupyterLab
```

## Tests

```bash
uv run --package linearml-core pytest packages/core/tests --cov=linearml_core
```
