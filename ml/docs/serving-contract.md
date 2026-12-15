# Serving contract

Every hub service is a FastAPI app that exposes the same versioned
self-description and two health routes: `GET /manifest`, `GET /healthz`, and
`GET /readyz`. The domain surface underneath is intentionally not uniform;
each service keeps its native catalog, inference, and training contract.

## Uniform: `/healthz` + `/readyz`

`linearml_core.middleware` owns the request-ID and bounded-body middleware used by
the services. Existing imports from `linearml_core.serving` remain supported.

Provided by `linearml_core.serving`:

- **`add_liveness_route`** registers `GET /healthz` — pure liveness, always
  `200` while the process is up, with no dependency checks. Liveness must
  never itself depend on anything that can be down (a DB check here would
  turn a DB outage into a container restart storm).
- **`add_readiness_route`** registers `GET /readyz` — a deploy/orchestration
  gate. Calls a service-supplied `ready()` callback and returns `503` when
  it's falsy, so an unready service fails its healthcheck loudly instead of
  going green and then erroring on every request.
- **`add_health_routes`** registers both in one call.

A service that already has its own richer `/healthz` (resume) can add just
`/readyz` via `add_readiness_route` without touching its existing route.

| Service | `/healthz` | `/readyz` readiness signal |
|---|---|---|
| hub | `{ok, service, version, environment}` | the application manifest loaded with at least one registered service |
| pad | `{ok, service, mode, trained, capabilities}` | always ready: every capability is deterministic |
| resume | `{status, parsers, extractors, engines}` (native, unchanged) | at least one parser AND one extractor engine registered |
| news | `{ok, service, engine, embedding_engine, degraded}` | always ready: embed, sentiment, and rank are deterministic |
| voice | `{ok, service, mode}` | production (`mode: retired`) is always ready; outside production the `VOICE_ML_STUB=1` stub is loaded and FFmpeg and FFprobe are available |

The ERP service in `linear-erp-oss/ml` uses the same routes from `linearml_core.serving`
and documents its own readiness and task contract there.

Docker Compose healthchecks (see `docker-compose.yml`) probe `/readyz` for all
services, so a process is not marked healthy until it can serve its contract.
Railway's gateway deploy probes `/readyz` too (see [deploy.md](deploy.md)).

## Uniform: `GET /manifest`

Provided by `linearml_core.contracts.add_manifest_route`, every service returns
the strict `ServiceManifest` schema:

```json
{
  "schema_version": "1.0",
  "service": "linearml-pad",
  "version": "1.0.0",
  "application": "pad",
  "description": "Deterministic utilities for LinearBits learning and job tools.",
  "owner": "LinearBits",
  "capabilities": ["roles"],
  "endpoints": [
    {"name": "manifest", "method": "GET", "path": "/manifest"},
    {"name": "predict", "method": "POST", "path": "/predict/{module}"}
  ]
}
```

The schema forbids extra fields, currently accepts only
`schema_version: "1.0"`, constrains endpoint methods to `GET`, `POST`, `PUT`,
`PATCH`, or `DELETE`, and requires endpoint paths to start with `/`. The route
is read-only and deterministic.

| Service | Manifest capability and endpoint coverage |
|---|---|
| hub | Fleet discovery/readiness, catalog, tool launchpad, metrics; advertises its manifest/health, `/api/v1/*`, and `/metrics` routes. |
| pad | Deterministic helper modules; advertises manifest/health, model catalog/detail, and module inference routes. |
| news | Embed, sentiment, rank, and impression logging; advertises manifest/health, `/models`, `/predict/*`, and the impression route. |
| resume | Resume parse/extract/catalog/configuration capabilities; advertises manifest/health and its native `/api/*` routes. |
| voice | Voice clone/text dub/audio dub capabilities; advertises manifest/health, `/models`, `/clone`, and `/dub`. |

The service owns this runtime description. The hub's central `services.toml`
registry separately owns fleet admission, addresses, adapters, and stable
operator-facing metadata. Native catalog endpoints remain authoritative for
the live inventory.

The hub requests readiness, manifest, and catalog data concurrently for each
service, and probes all registered services concurrently. Its service snapshots
include:

- `status`: `ready`, `degraded`, or `offline`, derived from readiness/reachability.
- `manifest_status`: `available`, `invalid`, or `unavailable`.
- `manifest_url`, deployed `version`, and `manifest_schema_version`.
- `endpoints`: the validated `ServiceEndpoint` records, or an empty list when
  the manifest is invalid/unavailable.

Manifest failure is reported independently and does not turn an otherwise
ready service into `degraded`. When a manifest is valid, the hub unions its
capabilities with the registry baseline and prefers its deployed version.

## Service-specific surface

### hub (`linearml_hub.app`)

```
GET /api/v1/overview    fleet summary, snapshots, catalogs, and tool links
GET /api/v1/services    normalized application-service status
GET /api/v1/catalog     flat cross-application catalog
GET /api/v1/tools       open-source toolchain directory
GET /metrics            Prometheus request count and latency metrics
```

The hub is an independent read-only control plane. It probes native service
contracts concurrently and translates only discovery/catalog data; direct
inference and training remain on the owning service.

### pad (`linearml_pad.serving.app`)

```
GET  /models             always [] — no capability uses a trained model
GET  /models/{module}    404 for a supported module, 410 for a retired one
POST /predict/{module}   module-specific JSON in -> module-specific JSON out
```

The capabilities are the deterministic predictors in
`ml/services/pad/src/linearml_pad/serving/deterministic.py`; each module's
`runtime.py` documents its request and response keys. Retired trained modules
answer `410`, unknown modules `404`. The Learn gateway
(`backend/internal/domains/learning/learning/ml_gateway.go`) turns a missing
capability into `{"available": false}` so product surfaces hide instead of
erroring.

### resume (`linearml_resume.api`)

```
GET    /api/parsers                    registered parser engines
GET    /api/formats                    supported upload formats
GET    /api/llm-configs                configured LLM providers
PUT    /api/llm-configs/{slug}
DELETE /api/llm-configs/{slug}
POST   /api/llm-configs/{slug}/test
POST   /api/parse                      parse an uploaded resume
POST   /api/extract                    structured field extraction
```

### voice (`linearml_voice.api`)

```
GET    /models                         [] in production; the stub's status otherwise
POST   /clone                          410 in production; the stub persists a voice artifact
POST   /dub                            410 in production; the stub synthesizes a fixture
```

Local voice models are retired, so production answers `410` for `/clone` and
`/dub`. Outside production the explicit `VOICE_ML_STUB=1` enables a development
stub for fixtures. Its path inputs must resolve below the configured shared data
root. Clone writes a provenance manifest with artifact and reference hashes; dub
rejects unprovenanced or modified artifacts, non-WAV outputs, and output/input
path collisions.

## Error contract

Voice returns `{"ok": false, "error": "..."}` for validation, readiness,
not-found, method, backend, and unexpected failures.

Predictor `ValueError` (malformed/unsupported payload) maps to HTTP `422` in
pad. resume has its own `{"error": {"code", "message"}}` envelope.
