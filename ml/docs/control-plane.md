# Hub control plane

`linearml-hub` is the independent, read-only front door for the ML platform. It
does not import application code or replace native inference routes. It discovers
services from a manifest, probes them concurrently, normalizes their catalogs,
and serves the operator console and a stable versioned API on port 8088.

## Run it

```bash
make hub-serve
# console:  http://localhost:8088
# OpenAPI:  http://localhost:8088/docs
# metrics:  http://localhost:8088/metrics
```

With Docker, `make up-hub` starts only the control plane. `make up-workbench`
starts it with JupyterLab. Application services can be started independently
with `make up-serving`; the ERP service runs from `linear-erp-oss/ml`. Offline
services are a normal, explicit UI state rather than a hub startup failure.

## API

| Route | Purpose |
|---|---|
| `GET /manifest` | The hub service's own versioned capabilities and advertised endpoints. |
| `GET /healthz` | Process liveness, version, and environment. |
| `GET /readyz` | Control-plane process readiness and registered service count. Always 200 when the hub registry loaded (safe for k8s). Also returns advisory `fleet_healthy` / `degraded` from the last cached fleet probe (false/`degraded: true` before the first overview probe). |
| `GET /api/v1/overview` | Fleet summary, service snapshots (including manifest state), normalized catalogs, and tool links. |
| `GET /api/v1/overview?refresh=true` | Bypass the short status cache and re-probe every service. |
| `GET /api/v1/services` | Normalized service readiness and capability records. |
| `GET /api/v1/catalog` | Flat cross-application model/parser catalog. |
| `GET /api/v1/tools` | Configured open-source toolchain directory. |
| `GET /api/v1/training-jobs`, `GET /api/v1/train-status` | `410`: local model training was retired. |
| `GET /metrics` | Prometheus text metrics for hub request count and latency. |

Every response receives a request ID and defensive browser headers. The console
uses same-origin assets only, applies a restrictive content-security policy, and
renders API data through DOM text nodes rather than HTML injection.

## Registry, service manifests, and adapters

`services/hub/src/linearml_hub/services.toml` is the central fleet registry. It
is authoritative for which services the hub admits and probes, their stable hub
IDs and operator-facing identity, private probe/public/docs URLs, catalog paths
and adapter, baseline ownership/capabilities, and source link. Environment
variables override URLs, which keeps the same registry usable from a local
process, inside Compose, or behind production ingress. The registry does not
claim ownership of a service's implemented API.

Every running service—including the hub—owns a deterministic `GET /manifest`
response using `linearml_core.contracts.ServiceManifest`. That response is the
runtime source of truth for its deployed version, manifest schema version,
implemented capabilities, and advertised endpoints. Native catalog endpoints
remain the source of truth for currently available models, tasks, parsers, and
formats.

The current snapshot deliberately preserves both layers. Registry metadata
supplies `id`, `name`, `application`, `description`, `owner`, and browser/probe
links. A valid service manifest supplies `version`, `manifest_schema_version`,
and `endpoints`; its capabilities are unioned with the registry baseline.
Registering a service never causes the hub to import its code or dynamically
route its training and inference APIs.

The adapter named by `catalog_adapter` lives in `linearml_hub.adapters` and only
translates a native response into `CatalogItem`. This lets applications keep
their existing inference and training contracts while the hub presents one
searchable inventory. Add adapters for genuinely different response shapes;
reuse `generic` when a service already returns a list of `{id, name, version,
kind, status, metrics}` objects.

For every registered service, readiness, `GET /manifest`, and native catalog
requests run concurrently; all services are also probed concurrently. Strict
timeouts and a short cache prevent one slow application from blocking the
fleet. `GET /api/v1/overview?refresh=true` bypasses that cache.

Each service object returned by `/api/v1/overview` and `/api/v1/services`
includes `manifest_url`, `version`, `manifest_status`,
`manifest_schema_version`, and `endpoints`. `manifest_status` is `available`
when the response validates against the strict schema, `invalid` when JSON is
returned but fails validation, and `unavailable` for a failed/non-successful
request. Invalid or unavailable manifests produce a null schema version and an
empty endpoint list; they do not by themselves change readiness. A successful
readiness response is `ready`, a reachable non-ready response is `degraded`,
and transport failure is `offline`.

## Production boundary

The control-plane endpoints are read-only. Keep native training, configuration,
and inference authorization at the application service or authenticated gateway.
For remote deployment, expose all components through TLS ingress, use browser-
reachable public URLs separately from private probe URLs, and keep model stores,
databases, notebooks, and orchestration tools on private networks. See
[SECURITY.md](../SECURITY.md) for the deployment baseline.
