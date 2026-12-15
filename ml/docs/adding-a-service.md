# Adding a new service to the hub

Every service is a FastAPI app with its own serving logic, built on the
shared health and manifest contract from `linearml-core`.

## Build the service

1. `services/<name>/` with a `pyproject.toml`:
   ```toml
   [project]
   name = "linearml-<name>"
   dependencies = ["linearml-core", ...]
   ```
   and register it in the root `pyproject.toml`'s
   `[tool.uv.workspace] members` (already a glob — `services/*` — so no edit
   needed there) plus `[tool.uv.sources]`:
   ```toml
   linearml-<name> = { workspace = true }
   ```
2. Build a normal FastAPI app however makes sense for the domain.
3. Bolt on the uniform health contract from `linearml_core.serving` (see
   [serving-contract.md](serving-contract.md) for the exact semantics):
   ```python
   from linearml_core.serving import add_health_routes

   add_health_routes(app, service="linearml-<name>", ready=my_ready_check)
   ```
   If the service already has its own `/healthz`, add just readiness:
   ```python
   from linearml_core.serving import add_readiness_route

   add_readiness_route(app, service="linearml-<name>", ready=my_ready_check)
   ```
   `ready()` returns a bool, or a dict with a `"ready"` key plus any extra
   detail to echo back in the response.
4. Add it to `docker-compose.yml` (`serving` profile) with a healthcheck
   probing `/readyz` (see the existing `pad-api`/`news-api`/`resume-api`
   entries — they all use the same `python -c "import urllib.request..."`
   one-liner so no `curl` needs to be installed in the image).
5. Register it in `services/hub/src/linearml_hub/services.toml` with its probe
   URL environment variable, browser-facing public URL, owner, capabilities,
   readiness/manifest paths, and catalog paths. Reuse the `generic` adapter if
   it already returns normalized catalog records; otherwise add a small pure
   translator in `linearml_hub.adapters` with contract tests.

## Required: `GET /manifest`

After creating the FastAPI app, publish its service-owned self-description:

```python
from linearml_core.contracts import (
    ServiceEndpoint,
    ServiceManifest,
    add_manifest_route,
)

add_manifest_route(
    app,
    ServiceManifest(
        service="linearml-<name>",
        version=__version__,
        application="<name>",
        description="What this service provides.",
        owner="<team>",
        capabilities=("model.predict",),
        endpoints=(
            ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
            ServiceEndpoint(name="liveness", method="GET", path="/healthz"),
            ServiceEndpoint(name="readiness", method="GET", path="/readyz"),
            ServiceEndpoint(name="predict", method="POST", path="/predict/{model}"),
        ),
    ),
)
```

`ServiceManifest` accepts only schema version `1.0`; extra fields are rejected,
endpoint methods are constrained to the supported HTTP verbs, and endpoint
paths must begin with `/`. Keep the manifest deterministic and update it in the
service whenever its version, capabilities, or public endpoints change.

The hub fetches readiness, the manifest, and catalogs concurrently. A missing
or invalid manifest is exposed separately as `manifest_status=unavailable` or
`invalid`; it does not override the service's readiness result.

The ownership boundary is intentional:

- `services.toml` centrally controls fleet admission, stable hub identity,
  routing/probe URLs, adapters, and operator-facing metadata.
- `GET /manifest` is owned by the running service and describes its deployed
  version, schema, implemented capabilities, and advertised endpoints.
- Native catalog routes own the live model/task/parser inventory; the adapter
  only normalizes that data for cross-application search.

## Either path

- Run `uv lock` from the repo root after adding the new `pyproject.toml`.
- Register the service in `services/hub/src/linearml_hub/services.toml` and add
  or reuse a catalog adapter so it appears in fleet status and the unified
  catalog.
- Add contract tests that validate `GET /manifest` against `ServiceManifest`
  and verify every advertised endpoint exists on the app.
- Add a light test suite under `services/<name>/tests/`; wire it into
  `make test` and into `make ci`.
- Update the service table in the root [README.md](../README.md) and this
  hub's [architecture.md](architecture.md).
- Document authentication scopes, tenant and PII boundaries, request limits,
  ownership, SLOs, metrics/traces, and an operational rollback path. Test that
  readiness fails truthfully, authorization is default-deny outside local
  development, and one unavailable dependency cannot block the hub fleet view.
