# Linear Pad Game Server

> **Architecture:** See [the package and service map](#architecture) for module boundaries and runtime ownership.

The backend is a lean Go service for realtime arcade rooms and optional durable arcade data. It pairs players into rooms, relays game-owned JSON, and exposes REST APIs for profiles, leaderboards, match history, content, canvases, interview sessions, and prep plans when Postgres is configured.

## Operating model

- **Realtime first.** Rooms live in memory for the life of a match and are
  reclaimed after the last connection leaves.
- **Durable when configured.** `DATABASE_URL` enables `/api/*` persistence through
  embedded migrations, generated queries, and Postgres-backed stores.
- **Game-agnostic relay.** The server never interprets a game move. Clients send
  JSON over `relay`; only the host can publish shared `state` for reconnects,
  spectators, and late joiners.
- **Stdlib WebSocket.** RFC 6455 upgrade and framing are implemented on the Go
  standard library. Postgres persistence is the only major runtime dependency.
- **Separate from canvas CRDT.** Realtime canvas collaboration belongs to the
  Hocuspocus service. This server owns arcade rooms and backend REST domains.

## Local development

```bash
# from backend/ (this directory)
python3 scripts/prepare-zen-native.py # once after checkout or cleaning bin/
go run ./cmd/server             # listens on :8070
PORT=8070 go run ./cmd/server   # same default (do not use 9000 — ML MinIO)
go run ./cmd/server -addr :8070 # explicit address

# from the linear-bits repository root
make backend            # stays up after the terminal closes; restarts if it exits; mail off (PAD_API_SEND_MAIL=1 to send)
make backend-stop       # stop it
```

Backend Make targets, CI, Docker, and the API supervisor prepare the pinned Zen
binding automatically. Direct Go commands need the preparation command above
(or `make backend-native` from the repository root) first. It requires Python
3.11+ and Go, verifies the upstream module and native archive checksums, and
caches a checksum-pinned LLVM tool inside ignored `backend/bin/zen-native/`.
Only unused Rust LTO metadata is removed; Go security checks remain enabled.
The original module cache is unchanged, and the generated replacement retains
upstream `go.mod`, `go.sum`, source, and license metadata. Repeated preparation
verifies and reuses the local output without downloading again. Darwin and Linux
on amd64/arm64 are supported; other hosts/targets fail explicitly. Cross-compiling
requires preparing again with the intended `GOOS`/`GOARCH` and a suitable C toolchain.
Do not prepare different targets concurrently in the same checkout.

Point the frontend at this service with `VITE_API_SERVER_URL`; see
`web/.env.example`.

Jobs is served by the sibling `../linear-job-oss/backend` Go module (`github.com/LinearBits/linear-job`, injected via `-tags jobs_embedded` through `shared/jobcontract` and `internal/app/subsystem_jobs.go`) for Learn's `/jobs` module:
`/api/jobs/*`, `/api/resumes/*`, `/api/employer/*`, `/api/extension/v1/*` and
the Resend inbound-mail webhook `/api/mail/inbound/webhook`, on Pad's own
sessions and the `linear_job` schema. Every route closes with the `jobs` flag;
while `jobs_customers` is off, only a signed-in, non-impersonating owner or admin
may call any of them (others get 403 `Jobs is in admin preview`). The
transactional Jobs workers always start (notification and personal-forward
outboxes, interview reminders, saved-search digests, email-apply retries, the
IT-only sweep, résumé lease recovery); the ones that poll third parties or spend
AI (ATS/aggregator ingest, embeddings, autopilot) start only with
`JOBS_INGEST_ENABLED=true`, and then on one replica at a time under a Postgres
advisory lock. Every pass stands down while the `jobs` flag is off.
`JOBS_IT_ONLY` (default on) keeps ingest, browse and employer publishing to tech
roles: every catalog row carries a `role_category`
(`jobs/roles.Classify`), the sweep classifies and hides non-tech rows, and
publishing a non-tech employer posting answers 422. The operator's ingest policy
(`jobtrace_ingest_settings`, edited at Admin → Jobs → Sources)
narrows ingest further to a market (United States or worldwide) and a set of the
13 tech role categories, and lets feeds register the public ATS boards their
postings link to.

Job Companion (`../linear-browser-extension-oss/extensions/job-companion`) calls `/api/extension/v1/*` from a
`chrome-extension://` or `moz-extension://` origin with its `ljx_` bearer
token; those bearer calls skip the browser-Origin allowlist (the token routes
under `/api/extension/v1/tokens` are cookie-authenticated and keep it).

The Resend inbound route (Resend → Webhooks → `email.received`) must point at
`https://linearbits.com/api/mail/inbound/webhook` with `RESEND_WEBHOOK_SECRET`
set; replies are lost once Resend's retries expire, and the route answers 503
while `jobs` is off.

The standalone `linear-pad-jobs` service still runs with its own database and
accounts until it is retired. While `JOBS_API_BASE_URL` and `JOBS_SERVICE_TOKEN`
are set, the admin BFF proxy under `/api/admin/jobs/*` forwards to it, account
export/erasure also call its privacy routes, and the dashboard reads its
metrics. Company ids must be canonical UUIDs and source keys plain slugs (a
malformed one is a 400, never spliced into the upstream path), and each
forwarded mutation writes a `kernel.audit_logs` row. **At retirement unset both
variables**: export/erasure then cover `linear_job` here alone (the erasure plan
already lists every Jobs table) and the dashboard/daily-report Jobs KPIs come
from `linear_job` natively. Pad admin's apply-credit endpoints
(`/api/admin/users/{id}/credits`) read and correct the Jobs ledger
(`linear_job.jobtrace_apply_credits` / `jobtrace_credit_ledger`), the same
balance `GET /api/jobs/credits` shows.

Native operator routes for the Jobs console (all need `CanManageJobSources`):
`GET /api/jobs/admin/kpis`, `GET /api/jobs/admin/moderation` +
`POST …/moderation/{jobId}/restore|hide`, `GET /api/jobs/admin/outbox` +
`POST …/outbox/{kind}/{id}/retry`, `GET|DELETE /api/jobs/admin/extension-tokens`,
`GET /api/jobs/admin/employer-verifications`, plus the existing sources,
companies, poll, enrich-logos, worker-status and autoapply-stats routes.

For LAN play, the default works without extra config: the frontend connects to
`ws://<your-host>:8070`, so open the frontend on the laptop IP from both phones.

## HTTP surface

| Method | Path                              | Purpose |
| ------ | --------------------------------- | ------- |
| GET    | `/ws?room=CODE&name=NAME&pid=PID` | Upgrade to a game-room WebSocket |
| GET    | `/new`                            | Mint a fresh room code: `{"code":"<12 chars>"}`; for a signed-in caller (cookie sent) the code is reserved to them for 30 min so `PATCH /api/interviews/{id}` can bind it |
| GET    | `/healthz`                        | Liveness: `{"status":"ok","rooms":N,"arcade":?}` (no DB probe) |
| GET    | `/readyz`                         | Readiness when Postgres-backed APIs can accept traffic (200 ready, 503 not). Public callers get `{"status","ok"}` only; a loopback caller with no proxy headers or a signed-in admin also gets the release SHA, migration max, required-seed checksums, and a `freePractice` report (Railway health uses the status code; the release script also requires `freePractice.current`) |
| GET    | `/`                               | Plain-text service banner |
| *      | `/api/*`                          | Durable arcade and app APIs when `DATABASE_URL` is set |

`pid` is optional but recommended: a stable, client-minted id (e.g. persisted in
`localStorage`) that identifies the *player*, not the connection. Reconnecting
with the same `pid` reclaims that player's original slot/role in the room -
important for a host, whose role controls who may publish shared `state` - even
across a dropped socket. If the previous connection for that `pid` is still
technically open but has gone stale (e.g. a phone that lost network without a
clean close), the reconnect actively replaces it rather than waiting on the
60s keepalive timeout or being wrongly rejected with `room-full`. Joining
without a `pid` (or with one that matches nothing) falls back to plain
lowest-free-slot assignment, same as before.

A signed-in caller is always seated under their profile id, whatever `pid` they
send. A caller with no session is seated under their `pid` in a `guest:`
namespace, so a token can never equal a signed-in player's seat key (profile ids
are public, e.g. in the leaderboards). The host's `kick` message still names a
guest by the bare token that guest minted.

## Realtime protocol

Client → server (text frames, JSON):

```jsonc
{ "t": "relay", "d": { /* any game move */ } }  // forwarded to the other player
{ "t": "state", "d": { /* shared config  */ } }  // host sets room state, echoed to peer
```

Server → client:

```jsonc
{ "t": "welcome",    "self": Peer, "peers": [Peer], "state": any, "now": 1730000000000 }
{ "t": "peer-join",  "peer": Peer }
{ "t": "peer-leave", "peer": Peer }
{ "t": "relay",      "from": "c1", "d": any }
{ "t": "state",      "d": any, "now": 1730000000000 }
{ "t": "error",      "msg": "room-full" }
```

`now` is the server clock (Unix ms) when the frame was sent. Clients measure their own
clock against it (`packages/realtime/src/serverClock.ts`), so an instant one client
publishes, such as a shared timer's end, means the same moment on every device. Older
clients ignore it.

`Peer = { id, name, role }` where `role` is `"host"` (first in, slot 0) or
`"guest"` (slot 1). A third connection to a full room gets `{"t":"error","msg":"room-full"}`
and is closed.

## Room contract

These rules are enforced in `internal/realtime/hub/room.go` and matter to every arcade game:

- **Seat 0 is always the host.** The first player to claim slot 0 gets `role: "host"`.
  Seat 1 keeps the historical `"guest"` name; seats 2–7 are `"player"`.
- **Only the host may publish shared `state`.** Guests and spectators relay moves over
  `relay`, but `setState` from a non-host is ignored. Games mirror authoritative
  snapshots from the host into room state for spectators and late joiners.
- **View-only seats cannot edit a board.** A relay carrying a board edit (a `__canvas`
  kind other than presence, or a `__subdoc` kind other than `cursor`) is dropped from a
  spectator, and from any non-host while the host's envelope has the board locked
  (`hub/viewonly.go`). Presence, chat and game moves still pass.
- **Capacity is 2–8 player seats.** Rooms default to 2 seats; the creating client may
  request up to 8. Extra joiners become spectators (up to 64), not rejected outright.
- **Roles are seat-fixed, not promoted.** When the host disconnects, their seat frees
  but stays slot 0. A reconnect with the same `pid` reclaims host. No automatic
  promotion of a guest to host.
- **Pid reclaim beats lowest-free-seat.** Reconnecting with a stable `pid` always
  returns to the same seat/role, evicting a stale connection still parked there.
- **Empty rooms are deleted.** When the last connection leaves, the room is marked
  `dead` and removed from the hub map so the code can be reused. A join that races
  with that teardown retries against a fresh room (see `JoinWith`).

## Architecture

The backend is a unified Go server rooted at `backend/` with local sibling modules resolved via `replace` directives in [`go.mod`](go.mod) (so local, CI, and Docker `GOWORK=off` builds resolve identically without a `go.work` file):

- `github.com/LinearBits/linear-bits` (`backend/`) — the unified API & ERP service (`cmd/server`, `internal/`, and `erp/`).
- `github.com/LinearBits/linear-bits/realtime` (`realtime/`) — the in-memory room engine, no DB dependency.
- `github.com/LinearBits/linear-bits/shared` (`shared/`) — shared cross-cutting helpers reused across Pad and ERP (`clientip`, `config`, `netguard`, `safe`, etc.).
- `github.com/LinearBits/linear-shared` (`third_party/linear-shared/`) — shared crypto and JSON HTTP response helpers.

`realtime` and `shared` live outside `internal/` so they are importable across module
boundaries (Go's `internal/` rule blocks cross-module imports). The `api -> realtime` and
`api -> shared` dependency edges are acyclic.

```
go.mod                      root module + local replace directives (./realtime, ./shared, ./third_party/linear-shared)
cmd/server                  unified enterprise server entrypoint (flags, http.Server)
db/                         canonical migrations, sqlc queries, embedded seeds (synced from repo-root db/)
erp/                        embedded Linear ERP Go runtime & 8 domain suites
internal/
  app/                      composition root: subsystem_*.go, service_routes.go, Module Kernel v2 (/api/ext/*)
  transport/http/           HTTP routes, middleware, and testable handler
  platform/                 shared cross-cutting packages (database, domainevents, entitlement, featureflags, httproute, auth/sessions, mail, storage, …)
  domains/
    identity/               auth, profile, people (unified cross-module presence & directory)
    learning/               content, learning, prep, games, learndrip, ext_study_journal
    career/                 resume (shared résumé parser), voiceclone (Jobs lives in ../linear-job-oss/backend)
    commerce/               billing (Stripe subscriptions/purchases/ledgers), bookings (unified crm_ops.appointments)
    collab/                 canvas, problemcanvas, interview, collab, collabrelay
    enterprise/             erpbridge (workspaces, HR certifications sync, revenue poster), search (unified /api/search), notifications (/api/notifications), feedback (crm_ops.tickets), extstorage
    admin/                  admin console API, unified audit (/api/admin/audit), unified revenue ledger, retention
realtime/                   module github.com/LinearBits/linear-bits/realtime
  hub                       rooms, presence, relay, shared state
  ws                        RFC 6455 handshake + framing
shared/                     module github.com/LinearBits/linear-bits/shared
  clientip                  trusted proxy/edge client IP resolution
  config                    env helpers
  extcontract               extension lifecycle, search hits, notifications, privacy contracts
  extkit                    ready-made extension HandlerKit, CRUD routes, PG/memory stores
  netguard                  canonical SSRF / non-public IP blocklist
  safe                      panic-safe goroutines, context-aware sleep, bounded body draining
third_party/linear-shared/  module github.com/LinearBits/linear-shared
  crypto                    AES secret encryption
  httputil                  shared JSON HTTP helpers
  mail                      Resend/SMTP outbound email
  migrate                   the one migration engine: Pad, Jobs and the embedded ERP
```

### Domain package map

| Package | Responsibility | Key routes |
| ------- | -------------- | ---------- |
| `domains/identity/auth` | Guest/email auth, SCS sessions, personal tenant provisioning | `/api/auth/*` |
| `domains/identity/profile` | Profiles, settings, AI integrations, GDPR export/erasure | `/api/profiles/*` |
| `domains/identity/people` | Cross-module member presence (`Learn` + `Jobs` + `ERP` + synced HR certifications) & staff People directory | `/api/people/me`, `/api/admin/people/*` |
| `domains/learning/games` | Arcade stats, match history, leaderboards, achievements, rooms, friends, daily challenge | `/api/stats/*`, `/api/matches/*`, `/api/leaderboard/*`, `/api/achievements/*`, `/api/games/*` |
| `domains/collab/interview` | Durable interview whiteboard sessions | `/api/interviews/*` |
| `domains/learning/learning` | Progress, FSRS reviews, recommendations, mastery, Ed25519 judge verification, checkpoints, Pad ML bridges | `/api/progress/*`, `/api/reviews/*`, `/api/learning/*`, `/api/assessments`, `/api/reads` |
| `domains/collab/collab` | Hocuspocus token mint + authz callback (shared secret with hocuspocus service) | `/api/collab/token`, `/api/collab/authz` |
| `domains/learning/content` | Learning catalog (public reads + admin CRUD/archive) | `/api/content/catalog`, `/api/content/problems/*`, `/api/content/admin/*` |
| `domains/collab/canvas` | Named saved collaboration boards (`crm_ops.collab_boards`) | `/api/canvases/*` |
| `domains/collab/problemcanvas` | Built-in per-problem study canvas (opaque Yjs update; reset, never deleted) | `/api/problem-canvases/*` |
| `domains/learning/prep` | Owner-held ordered prep plans + Pad ML session ranking | `/api/prep-plans/*` |
| `domains/commerce/billing` | Stripe plans, Embedded Checkout, portal, promo codes, `billing.*` ledgers | `/api/billing/*` |
| `domains/commerce/bookings` | Unified scheduling & booking reminders (`crm_ops.appointments`) | `/api/bookings/*` |
| `../linear-job-oss/backend` (`shared/jobcontract`) | Embedded Jobs board, ingest, applications, AI Apply, résumés, employer workspace, ERP hiring sync, global career search (injected via `-tags jobs_embedded`) | `/api/jobs/*`, `/api/resumes/*`, `/api/employer/*`, `/api/extension/v1/*` |
| `domains/enterprise/erpbridge` | Pad ↔ ERP workspace bridge, HR certifications sync (`people.employee_certifications`), Learn progress sync, platform revenue poster | `/api/erp/*` |
| `domains/enterprise/search` | Unified cross-module enterprise search across Learn, Jobs, People, Knowledge, Support, Bookings, Collab, ERP, and `app.SearchableModule` extensions | `/api/search` |
| `domains/enterprise/notifications` | Persistent Notification & Activity Center (`kernel.notifications`, `kernel.notification_preferences`, and `app.NotifyModule` sources) | `/api/notifications/*` |
| `domains/enterprise/feedback` | Unified support & product feedback tickets (`crm_ops.tickets`) | `/api/feedback/*`, `/api/admin/feedback/*` |
| `domains/enterprise/extstorage` & `ext_*` | Account-scoped extension storage plus isolated drop-in backend modules | `/api/extension-storage/*`, `/api/ext/<name>/*` |
| `domains/admin/admin` | Platform admin control plane, CMS, unified audit (`kernel.audit_logs`), unified revenue ledger (`billing.unified_revenue_ledger`) | `/api/admin/*` |
| `app` | Decomposed subsystem composition root (`subsystem_*.go`, `service_routes.go`) + extension module kernel | (mounts all `/api/*` and `/api/v1/*`) |

Each domain package owns its repository and obeys the 4-layer dependency rules enforced by `archtest` (`platform` -> `domains` -> `app` -> `transport`). `app` is the single composition root consumed by `cmd/server` and `internal/transport/http`.

## Persistence and generated seeds

Without `DATABASE_URL`, the server runs in realtime-only mode and `/api/*`
durable features are unavailable. With `DATABASE_URL`, the server opens Postgres,
registers REST routes, and can apply embedded migrations on startup.

`backend/db/seeds/` mirrors the canonical achievement, Linear Pad company, and learning
content seeds under `../db/`. The content seed is generated from the frontend catalog by:

```bash
cd ../web
npm run export-content-sql
```

Do not hand-edit embedded copies. Update canonical data or the exporter, regenerate,
then deploy with `RUN_CONTENT_SEED=true`. The seed re-runs (and records an
`applied` outcome) on every startup where the flag is set — it does not check
whether `courses` is already populated — but authored fields (`lesson_body`,
`title`, `summary`, `published_at`) are reconciled with admin-revision guards:
Content Studio edits are not clobbered. Metadata-only columns reconcile via
guarded `CASE` forms. Migration checksums live in `schema_migrations`, and the
latest seed outcomes live in `seed_runs`.

See [`db/README.md`](db/README.md) for database setup and migration rules.

## Optional arcade API

```bash
export DATABASE_URL="postgres://..."
export RUN_MIGRATIONS=true
go run ./cmd/server
curl -s localhost:8070/healthz   # liveness; includes "arcade": true when DB configured
curl -fsS localhost:8070/readyz  # readiness; fails until Postgres-backed APIs can serve
```

The frontend calls these APIs on the same origin as `VITE_API_SERVER_URL`.

## Test command

`go test ./...` operates on the current module only, so run it per workspace module:

```bash
for m in . realtime shared; do (cd "$m" && go test ./...); done
```

This covers the API domains, the framing + hub unit tests, and a real two-client socket relay.
Use `go build ./cmd/server` from `backend/` to build the server binary; the workspace
resolves `realtime` and `shared` locally.

## Production deploy

Build and run the Docker image anywhere that exposes HTTP/WebSocket on `$PORT`:

```bash
docker build -t linear-pad-gameserver backend/
docker run --rm -p 8080:8080 -e ALLOWED_ORIGINS=https://your-pages-origin linear-pad-gameserver
```

Production checklist:

- Set `ALLOWED_ORIGINS` to the exact frontend origin.
- Set `DATABASE_URL` when durable arcade/profile/content features are required.
- Migrate as a release step before the rollout (`server --migrate-only`; Railway's pre-deploy command), then serve with `RUN_MIGRATIONS=false`. Production refuses to serve a schema with pending migrations. `RUN_MIGRATIONS=true` migrates at boot instead.
- Enable `RUN_CONTENT_SEED=true` to bootstrap the learning catalog (idempotent via per-row `on conflict`; re-runs every startup, not gated on `courses` being empty).
- Enable `RUN_JOBTRACE_SEED=true` where Jobs ingest runs: it upserts the curated tech-company ATS boards in `linear_job.jobtrace_companies` (see [`db/OWNERSHIP.md`](db/OWNERSHIP.md)).
- Set `JOBS_API_BASE_URL` and `JOBS_SERVICE_TOKEN` together so linear-admin's Job Ops screens and pad GDPR export/erasure can reach the Jobs service. Account export and erasure fail if only one is set; leave both unset only for a Learn-only local boot.
- Keep frontend `VITE_API_SERVER_URL` pointed at the public backend URL.

### Self-Hosted & Reference Deployment

See [`../docs/DEPLOYMENT.md`](../docs/DEPLOYMENT.md) for self-hosted container deployment and the reference Railway configuration (maintainers configure optional overlay scripts via `LINEARBITS_PRIVATE_ROOT`).
Set runtime variables in your platform dashboard or environment (never in git):

| Variable | Purpose |
| -------- | ------- |
| `ALLOWED_ORIGINS` | Comma-separated browser origins, e.g. `https://linearbits.com,...`. With `COOKIE_CROSS_SITE` unset, cookies are `SameSite=Lax; Secure` for SSO via `api.linearbits.com`. |
| `DATABASE_URL` | Postgres connection string (reference Railway Postgres plugin) |
| `RUN_MIGRATIONS` | `true` to apply schema + achievement seed on startup |
| `RUN_CONTENT_SEED` | `true` to reconcile the embedded learning catalog (`/api/content/*`) on every startup |
| `SEED_TEST_USER_PASSWORD` | Shared password for reserved QA accounts `test1@linearbits.com` .. `test20@linearbits.com`. Created, marked `is_test`, and email-activated on non-production boots only. Production refuses this variable. |
| `JOBS_API_BASE_URL` | Base URL of `linear-pad-jobs`, for the `/api/admin/jobs/*` BFF proxy and GDPR export/erasure |
| `JOBS_SERVICE_TOKEN` | Shared service token for that proxy; must match the Jobs service |
| `PORT` | Set automatically by Railway |


### Environment

| Variable | Purpose |
| -------- | ------- |
| `PORT` | Listen port (default `:8070`) |
| `ALLOWED_ORIGINS` | Comma-separated browser origins allowed for WebSocket upgrade and CORS. Empty = LAN-dev cookies (`SameSite=Lax`, insecure). When set without `COOKIE_CROSS_SITE`, session cookies are `SameSite=Lax; Secure`. |
| `COOKIE_CROSS_SITE` | `true`/`1` enables `SameSite=None; Secure; Partitioned` for cross-site API hosts. Requires `ALLOWED_ORIGINS`. Do not set when using `api.linearbits.com` (breaks Pad ↔ Jobs SSO). |
| `DATABASE_URL` | Postgres URL for arcade persistence. Unset = realtime-only (no `/api`). |
| `RUN_MIGRATIONS` | Apply embedded SQL migrations + achievement seed on startup (`true`/`1`). Set `false` to skip. |
| `RUN_CONTENT_SEED` | Bootstrap learning catalog from embedded `content_seed.sql` on startup (`true`/`1`). Runs on **every** startup with the flag set (not gated on `courses` being empty); each row insert uses `on conflict do nothing`/`do update`, so re-running is idempotent, but an admin CRUD edit (svg, icon, archive, lesson_body) on a row the seed later `do update`s can still be overwritten on the next deploy — check the seed SQL's conflict clause for that column before assuming it's safe. |
| `SEED_TEST_USER_PASSWORD` | Shared password for reserved QA accounts `test1@linearbits.com` .. `test20@linearbits.com`. Set only on development/preview; production boots refuse it. Hashed on boot and re-synced when the value changes. Accounts are marked `profiles.is_test` and email-activated for authenticated QA. |
| `JOBS_INGEST_ENABLED` | `true`/`1` runs the Jobs loops that poll job boards or spend AI (ATS/aggregator ingest, embeddings, autopilot) on one replica at a time (Postgres advisory lock). Default off. The transactional Jobs loops (mail outboxes, reminders, digests, email-apply retries, IT sweep, résumé lease recovery) always run; every pass stands down while the `jobs` flag is off. |
| `JOBS_IT_ONLY` | Default on. Ingest keeps only tech roles, the IT sweep (boot + every 6 h) classifies every row's `role_category` and hides non-tech listings (employer postings included), and publishing a non-tech posting is refused; only an explicit `false`/`0`/`no`/`off` disables it. |
| `JOBTRACE_POLL_HOURS`, `JOBTRACE_FAST_POLL_MINUTES`, `JOBTRACE_AGGREGATOR_POLL_HOURS`, `JOBTRACE_LOGO_ENRICH_HOURS`, `JOBTRACE_OBSERVATION_RETENTION_DAYS` | Ingest cadence: full ATS sweep (2 h), saved-search fast lane (20 min), aggregators (1 h), logo enrichment (6 h), observation retention (30 days). |
| `USAJOBS_API_KEY`, `USAJOBS_USER_AGENT` | USAJobs aggregator credentials (user agent = registered email); the source is skipped unless both are set. |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY` | Adzuna feed (IT jobs category). `ADZUNA_COUNTRY` is a comma list of Adzuna country codes (default `us`). Skipped until both keys are set. |
| `JOOBLE_API_KEY`, `JOOBLE_LOCATION` | Jooble partner API, searched for software and IT roles (optional location). Skipped until the key is set. |
| `REED_API_KEY`, `FINDWORK_API_KEY` | Reed (United Kingdom) and Findwork.dev feeds. Each is skipped until its key is set. |
| `JOBTRACE_POLL_BATCH` | Company boards polled per full sweep (default 600, at most 5000), and per admin "Poll now". The sweep is self-cursoring, so with ~2,300 seeded boards each board refreshes about every 8 h. |
| `JOBTRACE_UNSEEN_EXPIRY_DAYS` | Days a role may go unseen before it is marked closed (default 21). Feeds and capped boards are partial samples, so this is how their closed roles leave the board; it only fires while the role's board or feed is still polling successfully (a feed must also have fetched something). Capped sources (a feed whose last poll filled its fetch cap; Workday, SmartRecruiters, Eightfold, Oracle HCM, Amazon and SuccessFactors boards) get three times the limit, since an open role can fall out of their newest-N window. |
| `OPENAI_EMBEDDING_MODEL` | Embedding model for job and résumé vectors (default `text-embedding-3-small`). |
| `RESUME_PARSER_API_URL`, `RESUME_PARSER_API_KEY`, `RESUME_PARSER_TIMEOUT_SECONDS`, `RESUME_PARSER_COMPARE_TIMEOUT_SECONDS` | Python résumé parser; unset URL = Go-only parsing. Timeouts default 35 s / 50 s. |
| `CAREERS_MAIL_DOMAIN`, `APPLY_MAIL_DOMAIN`, `RESEND_WEBHOOK_SECRET` | Candidate sender/new-signup domain (default `careers.linearbits.com`), legacy receive-only domain (default `apply.linearbits.com`), and the Svix secret for `POST /api/mail/inbound/webhook`. Verify careers sending and receiving in Resend before rollout; retain legacy MX for replies and existing employer logins. |
| `INTERVIEW_REMINDER_MINUTES` | Lead times for candidate interview reminders (default `1440,60`). |
| `RUN_JOBTRACE_SEED` | Upsert the curated tech-company ATS boards from embedded `jobtrace_seed.sql` on startup (`true`/`1`). Idempotent on slug; never overwrites a logo a feed already supplied. |
| `JOBS_API_BASE_URL` | Base URL of the retiring `linear-pad-jobs`, used by the `/api/admin/jobs/*` admin proxy, GDPR export/erasure and the dashboard Jobs KPIs. Unset (with `JOBS_SERVICE_TOKEN`) when the standalone is retired. |
| `JOBS_SERVICE_TOKEN` | Shared service token for that proxy, privacy calls and metrics; must match the Jobs service. Unset at retirement. |
| `MAX_ROOMS` | Cap on concurrent rooms; new-room `/ws` joins are rejected past this (default `5000`). Reconnects to existing rooms are never blocked by this cap. |
| `TRUST_PROXY_HEADERS`, `EDGE_PROXY_SECRET` | Production requires `TRUST_PROXY_HEADERS=true` (boot refuses otherwise). The client IP, which every rate limit is keyed on, is read from the edge's `CF-Connecting-IP` / `X-Forwarded-For` only when `EDGE_PROXY_SECRET` is also set and matches the edge's `X-LinearBits-Edge-Secret`. Without the secret the API still boots and logs one startup warning, but every request then resolves to the proxy's own address, so all IP-keyed limits share one bucket (and Regional Access pricing falls back to Standard). |

Rate limits (per client IP, IPv6 per /64): 60 WebSocket upgrades/minute, 20 `/new` calls/minute, 120 `/healthz` + `/readyz` probes/minute (loopback exempt). `/api` budgets are in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md#client-addresses-and-rate-limits).
