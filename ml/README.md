# LinearBits Python services

The gateway serves the Pad Python helpers and résumé parser. It can also mount
the Hub service directory, deterministic News API, and Voice compatibility API.

| Service | Port | Supported operations |
| --- | --- | --- |
| Gateway | 8088 | Mount services and aggregate their readiness |
| Pad | 8092 | Deterministic study, analysis, and text helpers |
| Resume | 8091 | Document extraction, rules-based parsing, and configured external LLM providers |
| News | 8094 | Hash vectors, heuristic ranking, and durable impression logging |
| Voice | 8095 | Compatibility and health endpoints, plus an explicit development fixture for FFmpeg workflows |
| Hub | 8088 | Service discovery, readiness, service catalog, and metrics |

The Voice fixture generates test audio. Local clone and dub requests return
HTTP 410 outside that fixture. The Hub responds with HTTP 410 for retired
training and model-zoo endpoints.

## Local use

```bash
make -C ml sync
make -C ml test
make -C ml native-serving
```

Serve a single component with `pad-serve`, `resume-serve`, `news-serve`,
`voice-serve` or `hub-serve`. Use `voice-stub-serve` for the development fixture.
`make -C ml up-serving` starts the standalone service images through Compose.

For a gateway with optional services, install the relevant extra with
`uv sync --package linearml-gateway --extra hub` from `ml/` and include that
service in `LINEAR_ML_GATEWAY_SERVICES`. Extras are `hub`, `news`, and `voice`.
Run the Hub standalone on a separate port if the gateway is already running.

## Local Pad integration tests

From the repository root, run `make backend-native` once, then `make -C ml smoke-pad-live`.
Install native PostgreSQL 18, Node, Go, uv with Python 3.12, OpenSSL and curl.
Set `LINEAR_TEST_POSTGRES_BIN` to the PostgreSQL binary directory if needed.

The command starts a temporary loopback database and a Pad gateway on separate
ports. It loads the public content seed and computes local News hash vectors
from eight titles for `TestLiveSimilarItems`. `TestLivePadSkillExtraction`
calls the gateway with a fresh test key. No hosted account, private data or
embedding provider is required. Both services and their temporary files are
removed on exit.

To maintain application integrations, keep the configured API keys and origins
when changing deployment settings. See [deployment](docs/deploy.md).
