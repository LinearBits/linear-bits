# LinearBits Python services

FastAPI services that give the LinearBits API text analysis, study planning, and résumé parsing.

[Services](#services) · [Quick start](#quick-start) · [How it fits together](#how-it-fits-together) ·
[Configuration](#configuration) · [Commands](#commands) · [Testing](#testing) ·
[Documentation](#documentation) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Most features in LinearBits work without these services. The Go API calls them for skill extraction and
other text helpers, and for résumé import. They use fixed rules and keyword lists, so you download no model
weights. Résumé parsing can also use an external LLM provider that you configure.

## Services

| Service | Port | Purpose |
| --- | --- | --- |
| [Gateway](services/gateway/README.md) | 8088 | Runs several services in one process and combines their readiness |
| [Pad](services/pad/README.md) | 8092 | Study, code, job, and text helpers |
| [Resume](services/resume/README.md) | 8091 | Extracts and parses résumé files |
| [News](services/news/README.md) | 8094 | Hash vectors, ranking, and impression logging |
| [Voice](services/voice/README.md) | 8095 | Compatibility endpoints and a test-audio fixture |
| [Hub](services/hub/README.md) | 8088 | Service directory, health overview, and operator console |

The gateway and the Hub use the same default port. To run both, give one of them another port.

Local model training is retired. Requests to a retired trained capability return HTTP 410.

## Quick start

You need `make`, [uv](https://docs.astral.sh/uv/), and Python 3.12. From the repository root:

```bash
make -C ml sync
make -C ml pad-serve
```

In a second terminal:

```bash
curl http://127.0.0.1:8092/healthz
```

The response contains `"ok":true`. Use `resume-serve`, `news-serve`, `voice-serve`, or `hub-serve` to run a
different service. `make -C ml native-serving` starts Pad, Resume, News, and Voice together, and
`make -C ml native-down` stops them.

## How it fits together

```mermaid
flowchart LR
  API["Go API"] -->|"/pad"| Gateway
  API -->|"/resume/api"| Gateway
  subgraph Gateway["Gateway :8088"]
    Pad
    Resume
  end
  Resume -. "only when configured" .-> LLM["External LLM provider"]
  Hub["Hub :8088"] -->|"probes /readyz"| Services["Any service URL"]
```

Each service is its own package and can run alone. The gateway imports the services you name and mounts each
one under its name. A deployment runs the gateway. Shared code, such as settings, authentication, and
health routes, is in [`packages/core`](packages/core/README.md).

Every service answers `GET /healthz`, `GET /readyz`, and `GET /manifest`. The
[serving contract](docs/serving-contract.md) defines them. The gateway itself has only the first two.

### Connect the Go API

Set these for the API process:

| Variable | Purpose |
| --- | --- |
| `LINEAR_ML_GATEWAY_URL` | Gateway address. The API adds `/pad` and `/resume/api` |
| `LINEAR_ML_PAD_BASE_URL` | Address of a separate Pad service. Overrides the gateway |
| `RESUME_PARSER_API_URL` | Address of a separate Resume service, ending in `/api`. Overrides the gateway |
| `LINEAR_ML_PAD_API_KEY`, `RESUME_PARSER_API_KEY` | Keys that the API sends. Both fall back to `LINEAR_ML_API__API_KEY` |

## Configuration

Copy [`.env.example`](.env.example) to `ml/.env`, then replace every `change-me` value. The main settings
are:

| Variable | Purpose |
| --- | --- |
| `LINEAR_ML_ENVIRONMENT` | `development` by default. Anything other than `dev`, `development`, `local`, or `test` counts as production |
| `LINEAR_ML_GATEWAY_SERVICES` | Services that the gateway mounts. The default is `pad,resume` |
| `LINEAR_ML_API_KEY` | Pad key, and the fallback for the other services |
| `LINEAR_ML_API__API_KEY` | Shared key for News, Hub probes, Resume, and Voice |
| `RESUME_PARSER_API_KEY`, `VOICE_ML_API_KEY`, `LINEAR_ML_HUB__API_KEY` | Keys for one service each |
| `RESUME_PARSER_ADMIN_API_KEY` | Key for the routes that change LLM provider settings |

In development, a service with no key accepts every request. In production, a service that needs a key
refuses to start without one.

## Commands

Run these from the repository root as `make -C ml <target>`:

| Target | Purpose |
| --- | --- |
| `help` | List every target |
| `sync` | Install every service and the development tools |
| `pad-serve`, `resume-serve`, `news-serve`, `voice-serve`, `hub-serve` | Run one service |
| `voice-stub-serve` | Run Voice with generated test audio |
| `native-serving`, `native-hub`, `native-status`, `native-down` | Run several processes without Docker |
| `up-serving`, `up-hub`, `down` | Run the application services or the Hub with Docker Compose, and stop them |
| `fmt`, `lint`, `typecheck`, `arch` | Format and check |
| `test` | Run every package's tests |
| `ci` | Run the full check, which also needs Docker Compose |

To add Hub, News, or Voice to a local gateway, follow the
[gateway guide](services/gateway/README.md#add-a-service).

## Layout

| Path | Contents |
| --- | --- |
| `services/` | One package per service |
| `packages/core/` | Shared settings, authentication, health routes, and metrics |
| `docs/` | Architecture, deployment, and service guides |
| `scripts/native/` | Process scripts for the `native-*` targets |
| `docker/`, `docker-compose.yml`, `Dockerfile` | Container setup. `Dockerfile` builds the gateway image |
| `notebooks/` | JupyterLab starting point |

## Testing

```bash
make -C ml lint
make -C ml test
```

### Local Pad integration tests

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

## Troubleshooting

| Message | Fix |
| --- | --- |
| `VOICE_ML_API_KEY is required in production` | Set the named key, or set `LINEAR_ML_ENVIRONMENT=development` for local work. Other services name their own key |
| `LINEAR_ML_GATEWAY_SERVICES must name unique supported services` | Use only `pad`, `resume`, `hub`, `news`, and `voice`, each once |
| `No module named 'linearml_news'` from the gateway | Install that service's [gateway extra](services/gateway/README.md#add-a-service) |
| HTTP 401, `invalid or missing API key` | Send `Authorization: Bearer <key>` or `X-API-Key: <key>` |
| Address already in use on port 8088 | The gateway and the Hub share it. Move one of them |

## Documentation

| Guide | Covers |
| --- | --- |
| [Architecture](docs/architecture.md) | How the packages depend on each other |
| [Serving contract](docs/serving-contract.md) | Health, readiness, and manifest responses |
| [Deployment](docs/deploy.md) | The gateway image and production settings |
| [Running natively](docs/local-native.md) | Local stacks without Docker |
| [Control plane](docs/control-plane.md) | The Hub and its optional tools |
| [Adding a service](docs/adding-a-service.md) | A new service from start to finish |

## License

AGPL-3.0-or-later. The [license map](../LICENSE-MAP.md) is authoritative.
