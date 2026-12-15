# Architecture

The ML workspace is a **uv workspace monorepo**: one shared foundation package
(`linearml-core`) plus six services, all resolved from a single `uv.lock`.
No service here trains or serves a self-hosted model. Pad, News and the résumé
parser run deterministic code; the résumé parser can also call an external
LLM provider that an operator configures. Each service keeps its native HTTP
contract, and the hub control plane normalizes discovery, readiness, and
catalog metadata without importing their code.

```mermaid
flowchart LR
    subgraph ws [linear-bits-oss/ml workspace]
        core[linearml-core]
        gateway["gateway :8088 (production image)"]
        hub["hub control plane :8088"]
        pad["pad helpers :8092"]
        resume["resume parser :8091"]
        news["news :8094"]
        voice["voice compatibility :8095"]
    end
    subgraph erpws [linear-erp-oss/ml workspace]
        erp["erp API :8093"]
    end
    learn["Learn Go backend"] -->|"/pad, /resume/api"| gateway
    gateway --> pad
    gateway --> resume
    operator["operators + developers"] --> hub
    hub -->|"readiness + manifest + catalog"| pad
    hub -->|"readiness + manifest + catalog"| resume
    hub -->|"readiness + manifest + catalog"| news
    hub -->|"readiness + manifest + catalog"| voice
    hub -->|"readiness + manifest + catalog"| erp
    core -.shared.- pad
    core -.shared.- resume
    core -.shared.- news
    core -.shared.- voice
    core -.shared.- hub
    core -.editable path dependency.- erp
```

Local day-to-day work uses the native process stack
([local-native.md](local-native.md)). MLflow, Prefect, JupyterLab, Label Studio,
MinIO, and the hub Postgres remain available as optional tooling through
`process-compose.yaml` and the Compose `mlops`, `labeling`, and `workbench`
profiles.

## Services

- **gateway** (`linearml-gateway`) — the production image. It mounts the
  services named in `LINEAR_ML_GATEWAY_SERVICES` (production: `pad,resume`)
  under `/<name>` and aggregates their readiness. See [deploy.md](deploy.md).
- **hub** (`linearml-hub`, :8088) — manifest-driven fleet status, normalized
  catalog, Prometheus metrics, versioned API, and static operator console. It is
  read-only and stays useful when application services are offline. See
  [control-plane.md](control-plane.md).
- **pad** (`linearml-pad`, :8092) — deterministic helpers for Learn and the
  job tools, listed in `services/pad/src/linearml_pad/serving/deterministic.py`.
  Retired trained capabilities answer `410`.
- **resume** (`linearml-resume`, :8091) — document extraction and the
  `unified-v1`/`layout-v1` résumé parsers, plus optional `llm-<slug>` parsers
  for configured external providers. It discards résumé text after responding.
- **news** (`linearml-news`, :8094) — deterministic hash vectors, heuristic
  ranking, and impression logging for Open News.
- **voice** (`linearml-voice`, :8095) — keeps the voice API shape. Production
  answers `410` for `/clone` and `/dub`; outside production `VOICE_ML_STUB=1`
  serves a development stub for fixtures.

The ERP service lives in the sibling `linear-erp-oss/ml` workspace. It installs
`linearml-core` from `../../linear-bits-oss/ml/packages/core` as an editable path
dependency, so the core modules it imports (`embeddings`, `evaluation`, `hpo`,
`model_zoo`, `tracking`, `serving`) stay here even though no service in this
workspace uses them. The hub registers it like any other service.

Each service is an independently deployable `services/*` member, so it pays only
for its own dependencies, while `packages/core` gives all of them one config
system and one uniform health/readiness contract (see
[serving-contract.md](serving-contract.md)).

## Data stores

- **Native `.local/` store** (default): MLflow SQLite plus artifact directory and
  Prefect `PREFECT_HOME` on disk, with no Docker required.
- **hub Postgres** (`docker/hub-postgres-init.sql`, Compose `mlops` profile):
  optional Docker-backed MLflow and Prefect state on host port 5434.
- **News impressions**: News writes impression features to the database named
  by `LINEAR_ML_DATABASE_URL`. Pad, resume, and voice hold no database
  connection.

## Embedding spaces (do not mix)

| Surface | Engine | Notes |
|---|---|---|
| Learn similar items and résumé chunks (Go backend) | Hosted embedding model from the configured AI provider | Stored with its model name; the Go backend never calls this workspace for embeddings |
| News `/predict/embed` | Deterministic 384-d hash vectors | The engine name carries a `+hash` suffix so callers cannot mistake it for a model |
| ERP semantic search and résumé matching (`linear-erp-oss/ml`) | `linearml_core.embeddings` spaces | MiniLM or hashing, recorded per artifact |

## Consumers

- The Learn Go backend calls the gateway over Railway private networking.
  `backend/internal/domains/learning/learning/ml_gateway.go` turns a missing or
  retired capability into `{"available": false}` so product surfaces hide it.
- Operators and developers use the hub console on `:8088`, or its read-only
  `/api/v1/overview`, `/api/v1/services`, and `/api/v1/catalog` endpoints. The
  hub probes private service URLs but returns separately configured
  browser-facing links.
