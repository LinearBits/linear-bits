# LinearBits API

The Go service behind LinearBits: the REST API, the realtime room server, and the host process for the
embedded ERP, Jobs, and collaboration relay.

[Quick start](#quick-start) · [Architecture](#architecture) · [HTTP surface](#http-surface) ·
[Realtime rooms](#realtime-rooms) · [Configuration](#configuration) · [Testing](#testing) ·
[Agent instructions](AGENTS.md) · [License](#license)

One binary, `cmd/server`, serves everything on one port (`8070` by default). With a Postgres database it
serves accounts, learning, games, billing, admin, search, and notifications. Without one it still runs
WebSocket rooms, so two browsers can play a game against each other with no setup. Some documents and
scripts call this service the Pad API. It is the same service.

## What it does

- **REST API.** Accounts, courses, progress, spaced review, interviews, saved boards, billing, support
  tickets, and the admin console under `/api/*`.
- **Realtime rooms.** In-memory WebSocket rooms for arcade games and shared boards. The server relays
  each client's JSON and never interprets a game move.
- **Collaboration relay host.** Starts the [Hocuspocus relay](../linear-services/hocuspocus/README.md) as
  a child process and proxies it at `/collab` when `COLLAB_RELAY_EMBEDDED=true`.
- **Embedded suites.** Links the [Linear ERP](https://github.com/LinearBits/linear-erp) and
  [Linear Jobs](https://github.com/LinearBits/linear-job) Go modules in the `full` build profile.
- **Extension modules.** Isolated backend modules mounted at `/api/ext/<name>/`, such as the
  [Study Journal](../extensions/study-journal/README.md).
- **MCP server.** `/mcp` and its OAuth endpoints, for assistants that act on a member's behalf.

## Quick start

You need:

- Go (the version is in [`go.mod`](go.mod)) and a C compiler
- Python 3.11 or newer, to prepare the native Zen rules engine
- Node.js 24.19.0, for the repository checks and the web app
- PostgreSQL 18 and its `psql` client, only for the `/api/*` routes
- `curl`, `lsof`, and Perl, for `make backend`

To run the web app, API, database, and collaboration relay together, use `make community-dev` from the
repository root. [Development](../docs/DEVELOPMENT.md#standalone-contributor-setup) describes that setup.

To run the API alone, from the repository root:

```bash
cp backend/.env.example backend/.env   # then set DATABASE_URL in it
export DATABASE_URL='postgres://...'   # the same value: db-migrate reads only your shell
make db-migrate
make backend                           # starts the API and keeps it running
```

Check it:

```bash
curl -s localhost:8070/healthz
# {"status":"ok","ok":true,"rooms":0,"arcade":true}   (field order can differ)
curl -s -o /dev/null -w '%{http_code}\n' localhost:8070/readyz
# 200
```

`arcade` appears only when a database is configured. `rooms` appears only for a loopback caller.

`make backend` runs a supervisor that restarts the API if it exits, and keeps it running after you close
the terminal. Logs go to `.local/logs/pad-api.log`. Stop it with `make backend-stop`. Outgoing mail stays
off unless you set `PAD_API_SEND_MAIL=1`.

### Run it with Go directly

```bash
cd backend
python3 scripts/prepare-zen-native.py   # once after checkout, or after cleaning bin/
go run ./cmd/server                     # listens on :8070
go run ./cmd/server -addr :9070         # another address
```

A plain `go run` links neither suite nor the Study Journal module, and it does not read `backend/.env`.
`make backend` does both, and it sets `APP_ENV=development`. Without that setting, `/readyz` returns 503 when
no database is configured. To play from phones on your network, run the web app with `VITE_LAN_DEV=1` and
open it on your computer's LAN address. The client then connects to the same host on port 8070.

### Native rules engine

The API uses [`gorules/zen-go`](https://github.com/gorules/zen-go), which ships a native archive.
`scripts/prepare-zen-native.py` checks the module and archive checksums, removes unused Rust link-time
metadata, and writes the result to the ignored folder `backend/bin/zen-go/`. A repeated run reuses it. The
script supports macOS and Linux on amd64 and arm64. To cross-compile, run it again with the target `GOOS`
and `GOARCH` and a matching C toolchain. Do not prepare two targets at once in one checkout.

### Build profiles

The `full` profile links the ERP and Jobs from `../linear-erp` and `../linear-job`. The `oss` profile needs
this repository alone. Make picks `full` when both checkouts exist and `oss` when neither does. Set
`LINEARBITS_PROFILE` to choose. [Build profiles](../docs/BUILD.md#build-profiles) lists the Go tags.

## Architecture

```mermaid
flowchart LR
  web["Web app"] -->|"/api/*"| http
  web -->|"/ws"| http
  web -->|"/collab"| http
  ext["Browser extensions and MCP clients"] -->|"/api/extension/v1, /mcp"| http

  subgraph server["cmd/server (one process, one port)"]
    http["internal/transport/http<br/>limits, CORS, routes"]
    app["internal/app<br/>composition root"]
    domains["internal/domains/*"]
    hub["realtime/hub<br/>in-memory rooms"]
    suites["Embedded ERP and Jobs<br/>(full profile)"]
    http --> app --> domains
    http --> hub
    app --> suites
  end

  http -->|"proxy"| relay["Hocuspocus child process"]
  domains --> pg[("PostgreSQL")]
  suites --> pg
  relay --> pg
```

`internal/` uses downward-only import layers. `transport` may import `app`, `app` may import the domains,
and domains may import `platform`. Tests in `internal/archtest/` enforce the layers, table ownership, and
a check that stops new code from reading the environment outside `internal/platform/config` and
`shared/config`. The rules are in
[Backend boundaries](../docs/ARCHITECTURE.md#backend-boundaries).

### Layout

| Path | Contents |
| --- | --- |
| `cmd/` | `server`, `migrate`, and maintenance commands ([Commands](#commands)) |
| `db/` | Migrations, sqlc queries, seeds, and table ownership ([database README](db/README.md)) |
| `internal/transport/http/` | Outer routes, rate limits, CORS, and health endpoints |
| `internal/app/` | Composition root: `subsystem_*.go` files, service routes, workers, and the module kernel |
| `internal/domains/` | Business domains, one package per area |
| `internal/platform/` | Shared internals: config, database, feature flags, audit, privacy, media, and others |
| `internal/archtest/` | Tests for import layers, table ownership, and environment reads |
| `realtime/` | Go module with the room engine (`hub`) and WebSocket wrapper (`ws`). No database dependency |
| `shared/` | Go module with helpers and contracts that the ERP, Jobs, and extensions also import |
| `packs/` | Catalog of installable content packs |
| `regression/` | Bruno regression collection and load tests ([regression README](regression/README.md)) |
| `scripts/` | Zen native preparation |

`realtime` and `shared` sit outside `internal/` because Go does not allow another module to import an
`internal` package. [`go.mod`](go.mod) resolves both, the Study Journal backend, and the sibling ERP and
Jobs modules with `replace` directives. CI and Docker build with `GOWORK=off`, so those directives, not
the root `go.work` file, decide what they link.

`shared/` provides the common Go foundation across Learn, ERP, and Jobs: structured logging
(`shared/logging`), the unified top-level RFC 7807 `Problem` HTTP error envelope (`shared/httputil`),
safe concurrency helpers (`shared/safe`), rate limiting (`shared/ratelimit`), service-to-service auth
(`shared/serviceauth`), the composable migration registry (`shared/migrate`), and transport-agnostic
internal HTTP ports (`shared/erpcontract/httpport`, `shared/jobcontract/httpport`) served under
`/api/internal/v1/*` when ERP or Jobs run standalone.

### Domains

| Domain | Packages | Main routes |
| --- | --- | --- |
| [identity](internal/domains/identity/README.md) | `auth`, `profile`, `people` | `/api/auth/*`, `/api/profiles/*`, `/api/people/me`, `/api/admin/people/*` |
| [learning](internal/domains/learning/README.md) | `content`, `learning`, `prep`, `games`, `problemcanvas`, `certifications`, `credential`, `techskills`, `orbit`, `reminders`, `learndrip`, `authoring` | `/api/content/*`, `/api/learning/*`, `/api/progress`, `/api/reviews*`, `/api/prep-plans/*`, `/api/games/*`, `/api/leaderboard/*`, `/api/credentials*` |
| [career](internal/domains/career/README.md) | `interview`, `resume`, `company`, `calendly`, `voiceclone` | `/api/interviews*`, `/api/resume/*`, `/api/company/*`, `/api/calendly/*`, `/api/voice/*` |
| [collab](internal/domains/collab/README.md) | `canvas`, `collab`, `collabrelay` | `/api/canvases`, `/api/collab/*`, `/collab` |
| [commerce](internal/domains/commerce/README.md) | `billing`, `entitlement` | `/api/billing/*`, `/api/enterprise/*` |
| [enterprise](internal/domains/enterprise/README.md) | `erpbridge`, `search`, `notifications`, `feedback`, `extstorage`, `mcp` | `/api/erp/*`, `/api/search`, `/api/notifications*`, `/api/feedback*`, `/api/extension-storage`, `/mcp` |
| [admin](internal/domains/admin/README.md) | `admin`, `engagement`, `clienterror`, `retention`, `maintenance`, `youtubestudio` | `/api/admin/*`, `/api/engagement/events`, `/api/client-errors` |

For the full inventory, run `go run ./cmd/routes` in `backend/`. It needs no database.

## HTTP surface

| Path | Purpose |
| --- | --- |
| `/ws` | Upgrades to a room WebSocket ([Realtime rooms](#realtime-rooms)) |
| `/new` | Returns a new room code, for example `{"code":"K7PQ2MXA9RTB"}` |
| `/healthz` | Liveness. Does not query the database |
| `/readyz` | Readiness: `200` or `503`. Public callers get `status` and `ok` only |
| `/api/*` | Application API. Needs `DATABASE_URL` |
| `/api/v1/*`, `/api/platform/*`, `/openapi.json`, `/docs` | Embedded ERP, in the `full` profile |
| `/collab` | Collaboration relay, when `COLLAB_RELAY_EMBEDDED=true` |
| `/mcp`, `/.well-known/*` | MCP endpoint and discovery documents |
| `/` | Plain-text service banner |

`/readyz` adds the release revision, migration level, seed checksums, and module health for a signed-in
admin, or for a loopback caller whose request carries no proxy headers. Without a database it returns
`200` in development and `503` elsewhere.

A code from `/new` is reserved for 30 minutes when the caller is signed in, so an interview can claim it.

### Jobs routes

In the `full` profile the [Linear Jobs](https://github.com/LinearBits/linear-job) module serves
`/api/jobs/*`, `/api/resumes/*`, `/api/employer/*`, `/api/extension/v1/*`, and the inbound mail webhook
`/api/mail/inbound/webhook`. It uses the same sessions as the rest of the API and its own `linear_job`
schema.

The `jobs` feature flag closes every Jobs route. While `jobs_customers` is off, only owners and admins
get in. Others receive `403` with `Jobs is in admin preview`. The Job Companion browser extension calls
`/api/extension/v1/*` with its own bearer token.

## Realtime rooms

A room lives in memory from the first join until the last connection leaves. Restarting the API ends
every room.

Connect to `/ws` with these query parameters:

| Parameter | Meaning |
| --- | --- |
| `room` | Room code |
| `name` | Display name |
| `pid` | Stable player id kept by the client. A reconnect with the same `pid` returns to the same seat. A host who drops from a room without an owner can lose the host seat to another player |
| `cap` | Player seats for a new room, 2 to 10. The default is 2 |
| `role=spectator` | Join as a spectator |
| `members=1` | Open the room to signed-in accounts only |

A signed-in caller is always seated under their profile id, whatever `pid` they send. Guests are kept in a
separate namespace, so a guest `pid` can never match a member's seat.

### Messages

Frames are JSON text. A client sends:

```jsonc
{ "t": "relay", "d": { /* any payload */ } }               // to everyone else in the room
{ "t": "relay", "to": "host", "d": { /* any payload */ } } // to the host only
{ "t": "state", "d": { /* shared state */ } }              // host only
{ "t": "seat",  "d": { "want": "spectator" } }             // or "player"
{ "t": "kick",  "d": { "pid": "..." } }                    // host only; "id" also works
{ "t": "ping" }
```

The server sends:

```jsonc
{ "t": "welcome", "self": Peer, "players": [Peer], "spectators": [Peer],
  "capacity": 2, "state": any, "now": 1730000000000 }
{ "t": "peer-join",   "peer": Peer }
{ "t": "peer-leave",  "peer": Peer }
{ "t": "role-change", "peer": Peer }
{ "t": "relay",       "from": "c1", "d": any }
{ "t": "state",       "d": any, "now": 1730000000000 }
{ "t": "error",       "msg": "seats-full" }
```

`Peer` is `{ id, name, role, pid? }`. The role is `host`, `guest`, `player`, or `spectator`. `now` is the
server clock in Unix milliseconds. Clients use it to agree on shared timers.
[`@linearbits/realtime`](../packages/realtime/README.md) is the React client for this protocol.

### Room rules

- **The first player is the host** and holds seat 0. Seat 1 is `guest`, and later seats are `player`.
- **Only the host publishes `state`.** The server keeps the latest value and sends it to late joiners.
- **Extra joiners become spectators.** A room holds up to 64. After that, a join gets `room-full`.
- **The host role moves when the host leaves.** The seated player with the lowest seat becomes host. An
  owned room, such as an interview or a reserved code, keeps the host seat for its owner instead.
- **View-only peers cannot edit a board.** Board edits from a spectator are dropped. So are edits from
  anyone but the host while the board is locked.
- **A kicked player cannot rejoin** for the life of the room.

| Limit | Value |
| --- | --- |
| Shared state | 256 KiB, or 1 MiB in owned and members-only rooms |
| One relay payload | 256 KiB |
| Relay traffic per room | 1 MiB per second, with 2 MiB bursts |
| Rooms per server | `MAX_ROOMS`, 5000 by default |
| Rooms per creator | 64 per address, 16 per account |
| Keepalive | Ping every 25 seconds. A silent connection closes after 60 seconds |

The rules live in [`realtime/hub/room.go`](realtime/hub/room.go) and
[`realtime/hub/viewonly.go`](realtime/hub/viewonly.go).

## Configuration

[`backend/.env.example`](.env.example) documents most settings. These are the ones most setups change:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8070` | Listen port |
| `DATABASE_URL` | unset | Postgres connection. Unset disables `/api/*` |
| `RLS_BYPASS_DATABASE_URL` | unset | Role for cross-tenant background work. Required in production |
| `OWNER_DATABASE_URL` | unset | Role that applies migrations, when it differs from `DATABASE_URL` |
| `RUN_MIGRATIONS` | off | Applies pending migrations at startup |
| `RUN_CONTENT_SEED` | off | Reconciles the learning catalog at every startup |
| `RUN_JOBTRACE_SEED` | off | Loads the curated company job boards for Linear Jobs at startup |
| `ALLOWED_ORIGINS` | unset | Browser origins allowed for CORS and WebSocket, separated by commas. Required in production |
| `COOKIE_CROSS_SITE` | off | Uses `SameSite=None` cookies for an API on another site. Needs `ALLOWED_ORIGINS` |
| `TRUST_PROXY_HEADERS`, `EDGE_PROXY_SECRET` | unset | Let the API read client addresses that your proxy forwards |
| `ERP_ENABLED`, `JOBS_ENABLED` | `auto` | Turn an embedded suite on or off (`auto`, `true`, `false`) |
| `COLLAB_RELAY_EMBEDDED`, `HOCUSPOCUS_AUTH_SECRET` | unset | Run the collaboration relay inside the API |
| `LINEAR_ML_PAD_BASE_URL` | unset | Optional Python [ML service](../ml/README.md) |
| `RESUME_PARSER_API_URL` | `http://127.0.0.1:8091/api` | Python résumé parser. The API uses its Go parser when the service does not answer. If you set `LINEAR_ML_GATEWAY_URL`, the default is that address plus `/resume/api` |
| `MAX_ROOMS` | `5000` | Concurrent rooms. Reconnects to an existing room are never blocked |
| `WS_RATE_LIMIT` | `60` | WebSocket upgrades per minute for one address |
| `NEW_ROOM_RATE_LIMIT` | `20` | `/new` calls per minute for one address |
| `API_RATE_LIMIT` | `120` | Base of the `/api` budgets |

[Client addresses and rate limits](../docs/DEPLOYMENT.md#client-addresses-and-rate-limits) explains how the
budgets combine. In production the API refuses to start with an incomplete configuration and lists every
problem at once. [Deployment](../docs/DEPLOYMENT.md#self-hosted-production) has the required settings.

## Database and seeds

`db/migrations/` holds the one migration tree for the API, Jobs, and the ERP. Create a migration with
`npm run new-migration` from the repository root and follow
[Writing a migration](../docs/DATABASE.md#writing-a-migration). Apply migrations as a release step with
`server --migrate-only` or `cmd/migrate`. Production refuses to serve a database with pending migrations.

`db/seeds/` is the only copy of the seed files. The content seed is generated from the web catalog, so do
not edit it by hand:

```bash
npm --prefix web run export-content-sql   # regenerate the file
make content-seed                         # regenerate and apply to DATABASE_URL
```

Content edited in the admin console is not overwritten when the seed runs again. See the
[database guide](../docs/DATABASE.md).

## Commands

From the repository root:

| Command | Use |
| --- | --- |
| `make backend`, `make backend-stop`, `make backend-restart` | Run the supervised API |
| `make backend-build` | Compile the server and migrate binaries into `backend/bin/` |
| `make backend-vet`, `make backend-lint` | Static checks. Lint needs `golangci-lint` |
| `make backend-test` | Go tests in every backend module |
| `make backend-check` | sqlc diff, vet, tests, and suite architecture checks |
| `make backend-integration-check` | Database tests on a disposable Postgres 18 |
| `make backend-sqlc-generate` | Regenerate query code from `db/queries/` |
| `npm --prefix web run build-api-types` | Regenerate the TypeScript wire types |
| `npm run new-backend-module` | Scaffold an extension module |

From `backend/`:

| Command | Use |
| --- | --- |
| `go run ./cmd/routes` | Print the route inventory |
| `go run ./cmd/mailpreview -out /tmp/mail-preview` | Render the email templates to files |
| `go run ./cmd/rekey-secrets -apply` | Re-encrypt stored secrets after a [key rotation](../docs/SECRETS_ENCRYPTION_KEY_ROTATION.md). It stops without `-apply` or `SECRETS_ENCRYPTION_KEY_PREVIOUS` |

## Testing

`go test ./...` covers one Go module at a time. Use `make backend-test` to test every module with the
right build tags. For a focused run:

```bash
GOWORK=off go -C backend test ./internal/transport/http -count=1
GOWORK=off go -C backend/realtime test ./hub -race
```

Tests that need Postgres skip themselves unless `TEST_DATABASE_URL` is set. Never point that variable at
a database you want to keep. [Testing](../docs/TESTING.md) has the full ladder.

## Add a module

Most new features belong in an isolated extension module. [Add a backend API
module](../docs/EXTENDING.md#backend-api-module) covers registration, workers, health checks, and privacy
rules. For work inside a core domain, read that domain's README first.

## Troubleshooting

| Message or symptom | Cause and fix |
| --- | --- |
| `database not configured; /api/* routes including /api/config/site are disabled` | Set `DATABASE_URL` in `backend/.env` and restart with `make backend-restart` |
| `/healthz` works but `/readyz` returns `503` | The database is unreachable or behind on migrations. Run `make db-migrate` |
| `migration(s) pending, first ...: run the release step` | Production does not migrate while serving. Run `server --migrate-only`, then start again |
| `invalid production configuration: ...` | The message lists each missing or invalid setting. Fix them all before you retry |
| `Only one of ../linear-erp and ../linear-job is checked out` | Check out both, or set `LINEARBITS_PROFILE=oss` |
| Go cannot find `bin/zen-go` | Run `make backend-native` |
| `APP_URL unset` at startup | Password-reset and welcome emails are not sent until you set `APP_URL` |
| `production cannot read client IP addresses from the edge` | Set `TRUST_PROXY_HEADERS` and `EDGE_PROXY_SECRET`. Until then every visitor shares one rate limit |

## Deploy

There is no separate backend image. The root [`Dockerfile`](../Dockerfile) builds the web app and this
server together, and `docker compose up -d --build` runs the self-hosted stack. See
[Deployment](../docs/DEPLOYMENT.md).

## License

The API is [BUSL-1.1](../LICENSE) application code. The collaboration paths named in the
[license map](../LICENSE-MAP.md#canvas) follow the [Canvas license](../LICENSE-CANVAS.md), and
`regression/` has its own [license map](regression/LICENSE-MAP.md). The
[repository license map](../LICENSE-MAP.md) is authoritative.

Report bugs in [GitHub issues](https://github.com/LinearBits/linear-bits/issues). Report security problems
as [SECURITY.md](../SECURITY.md) describes. [CONTRIBUTING.md](../CONTRIBUTING.md) covers pull requests.
