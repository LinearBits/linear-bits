# Python service hub

A directory of the LinearBits Python services: it checks their health, lists what they offer, and shows both
in an operator console.

The Hub reads from the other services and never sends them work. The application does not need it.

## Run it

From the repository root:

```bash
make -C ml sync
make -C ml hub-serve
```

Open <http://127.0.0.1:8088> for the console. Services that are not running appear as offline.

## API

| Path | Returns |
| --- | --- |
| `/api/v1/overview` | Fleet summary and each service. `?refresh=true` skips the cache |
| `/api/v1/services` | Service list with status |
| `/api/v1/catalog` | Models, tasks, and formats that the services report |
| `/api/v1/tools` | Links to MLflow, Prefect, and other tools |
| `/metrics` | Prometheus metrics |
| `/healthz`, `/readyz`, `/manifest` | The Hub's own health and description |

The former model-zoo, training-job, and training-status routes return HTTP 410.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `LINEAR_ML_HUB__HOST`, `LINEAR_ML_HUB__PORT` | `127.0.0.1`, `8088` | Address and port |
| `LINEAR_ML_HUB__API_KEY` | none | Key for `/api/v1/*` and `/metrics`. Required in production |
| `LINEAR_ML_HUB__<SERVICE>_URL` | The service's local port | Address that the Hub checks |
| `LINEAR_ML_HUB__<SERVICE>_PUBLIC_URL` | The service's local port | Address that the console links to |
| `LINEAR_ML_HUB__PROBE_TIMEOUT_SECONDS` | `2.5` | Limit for one check |
| `LINEAR_ML_HUB__CACHE_TTL_SECONDS` | `10` | How long a fleet result is reused |

`<SERVICE>` is `PAD`, `ERP`, `NEWS`, `RESUME`, or `VOICE`. When a key is set, the console asks for it. API
clients send it as a bearer token or as `X-API-Key`.

## Register a service

Add an entry to [`services.toml`](src/linearml_hub/services.toml) with its address variable, default URL, and
readiness path. To use another file, set `LINEAR_ML_HUB__MANIFEST_PATH`.
[Adding a service](../../docs/adding-a-service.md) covers the full process.

## Test

From `ml/`:

```bash
uv run --package linearml-hub pytest services/hub/tests
```
