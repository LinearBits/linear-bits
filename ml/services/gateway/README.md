# LinearBits Python gateway

Runs the LinearBits Python services in one process, behind one port and one readiness check.

This is what a deployment runs. By default it mounts [Pad](../pad/README.md) and
[Resume](../resume/README.md).

## Run it

From `ml/`, after `make sync`:

```bash
uv run --package linearml-gateway linear-ml-gateway
curl http://127.0.0.1:8088/healthz
```

```json
{"ok":true,"service":"linearml-gateway","services":["pad","resume"]}
```

## Routes

| Path | Service |
| --- | --- |
| `/healthz` | The gateway process is running, and which services it mounts |
| `/readyz` | Asks each mounted service for its readiness. Returns 503 when one is not ready |
| `/pad/...` | Pad, for example `/pad/manifest` |
| `/resume/...` | Resume. Its API is under `/resume/api` |
| `/hub/...`, `/news/...`, `/voice/...` | Present when you enable them |

Each probe has a limit of 3 seconds, so one stuck service cannot block `/readyz`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `LINEAR_ML_GATEWAY_SERVICES` | `pad,resume` | Services to mount, separated by commas |
| `HOST` | `0.0.0.0` | Address to listen on |
| `PORT` | `8088` | Port to listen on |
| `LOG_LEVEL` | `info` | Server log level |
| `LINEAR_ML_ENVIRONMENT` | `development` | Environment for the mounted services |

The gateway adds no authentication of its own. Each mounted service checks its own key, so set the keys for
every service that you mount. The default address accepts connections from other machines. For local work, set
`HOST=127.0.0.1`.

## Add a service

Hub, News, and Voice are optional extras. From `ml/`:

```bash
uv sync --package linearml-gateway --extra news
LINEAR_ML_GATEWAY_SERVICES=pad,resume,news uv run --no-sync --package linearml-gateway linear-ml-gateway
```

An unknown or repeated name stops the gateway at startup.

## Image

[`ml/Dockerfile`](../../Dockerfile) installs the locked Pad and Resume dependencies and leaves out local
model artifacts. [Deployment](../../docs/deploy.md) has the build command and the production settings.

## Test

From `ml/`:

```bash
uv run --package linearml-gateway pytest services/gateway/tests
```
