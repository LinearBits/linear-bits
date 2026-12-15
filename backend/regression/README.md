# Linear Pad backend regression and stress

This local-only harness combines a stateful Bruno regression collection with deterministic load, spike, soak, WebSocket, and rate-limit tests. The route contract covers the backend's registered HTTP surface. Generated probes and dynamic workflows validate routing, authentication, validation, CRUD behavior, trust boundaries, and panic-free failures.

## Requirements

- Node.js 24.19.0, Go, PostgreSQL, and the PostgreSQL CLI tools (`createdb`, `dropdb`, and `psql`).
- A PostgreSQL server reachable through a loopback host. Both runners reject non-loopback database hosts.
- Free local API and SMTP ports. Occupied ports are rejected before a server is started.

For a password-protected PostgreSQL server, set `PGPASSFILE` to an absolute path
to a mode-0600 password file. Use the loopback host, port, and user configured for
the run and `*` for the database so the entry also matches each scratch database.
Both runners check connectivity up front and fail if the credentials are missing.

Install the pinned Bruno CLI and WebSocket client once:

```bash
cd backend/regression
npm ci --ignore-scripts --no-audit --no-fund
```

## Five-round functional regression

```bash
ROUNDS=5 npm run test:local
```

Five is the default, so `npm run test:local` is equivalent. Each round creates and migrates a new `linear_pad_bruno_*` database, starts a fresh API on `127.0.0.1:18070`, verifies the runtime route composition, runs Bruno with the `local` environment, stops the API, validates the database marker, and drops only that round's database. Because the SMTP sink keeps no links, the runner turns off the `accountActivation` gate on the round database, and the collection gives each signed-up learner an owner Pro week through `/api/admin/comps` so saved-data routes answer 200 rather than 402. The stress harness does the same for its learners.

The committed [`environments/local.bru`](environments/local.bru) contains local bootstrap defaults only. The runner overrides its URL and credentials at execution time, enables mail against a loopback SMTP sink, and starts the service from an empty environment so production configuration cannot leak into the run. The SMTP sink records aggregate counts without retaining message bodies.

Evidence is written to a unique UTC-and-process-qualified directory under `reports/regression/<run-id>-regression/`; an existing path is never overwritten. The directory contains:

- `run-manifest.json` with whole-worktree state, Node/Bruno/Go versions, exact expected totals, collection/route/harness hashes, and hashes of the tested server and runtime route-checker binaries.
- Per-round sanitized Bruno JSON and JUnit reports, server logs, runtime route-composition evidence, and a redaction manifest containing post-sanitization hashes.
- `smtp-summary.json` proving a mail path reached the local sink, plus a generated `summary.md` that fails on missing/stale rounds, total drift, skips, test/request failures, unmounted routes, or critical log markers.

Bruno reporters omit all request/response bodies and headers. Capability-bearing URL path/query values, absolute workspace paths, and host identifiers are atomically normalized before aggregation; the runner then hash-verifies every artifact and scans the full evidence directory for local passwords, cookie markers, or any unsanitized private URL field.

## Route coverage contract

```bash
npm run check:coverage
```

The checker compiles the route inventory with the production server's build tags (`erp_embedded ext_study_journal jobs_embedded`, falling back to `no_erp`/`no_jobs` when a sibling checkout is absent; `scripts/server-build-tags.mjs` prints them, and the round and stress servers build with the same tags), uses the core registry and its recorded registration sites, then reads the top-level transport routes from the transport package's Go syntax tree. It rejects duplicates and requires a synchronized `.bru` request for every call. Each round boots the app and verifies that every declared service route resolves to its exact Go ServeMux pattern. The Bruno probes exercise transport routes over the live loopback server.

When the backend surface intentionally changes, regenerate and review the probes:

```bash
npm run generate:contracts
npm run check:coverage
```

Generated probes use run-scoped missing IDs and safe bodies, and explicitly reject an unmounted plain-text ServeMux 404. Stateful folders create unique emails, usernames, UUIDs, room codes, and captured resource IDs for positive workflows and cleanup.

## Stress commands

```bash
npm run test:stress-harness
npm run stress:smoke
npm run stress:local
npm run stress:spike
npm run stress:soak
npm run stress:rate
```

`test:stress-harness` runs the profile, metric, sanitizer, and post-shutdown finalizer unit tests without starting the service. Each load/rate command creates a marked `linear_pad_stress_*` database, a loopback API and SMTP sink, dynamic admin/learner/content/game/room fixtures, and a unique evidence directory under `reports/stress/<run-id>/`. It refuses to overwrite an existing report path and drops a database only when its run-specific comment marker matches.
The isolated API requires embedded ERP startup and supplies its own generated JWT key for the run.

### Canonical load profiles

| Profile | Stages | Total | Accounts | Purpose |
| --- | --- | ---: | ---: | --- |
| `smoke` | 5s at 4 VU/4 RPS; 10s at 8 VU/8 RPS | 15s | 8 | Fast semantic and harness check |
| `stress` | 20s at 8/8; 120s at 24/24; 60s at 48/72; synchronized 15s at 96/96; 10s at 8/8 | 225s | 96 | Warmup, steady, peak, burst, and recovery |
| `spike` | 10s at 8/8; synchronized 15s at 96/96; 20s at 8/8 | 45s | 96 | Abrupt 96-client spike and recovery |
| `soak` | 20s at 8/8; 600s at 16/16; 20s at 8/8 | 640s | 16 | Ten-minute sustained load and resource recovery |

`STRESS_DURATION_SCALE` accepts `0.05` through `10` and scales stage duration only. Any value other than `1` is explicitly labeled noncanonical in the report and must not be used as official performance evidence.

### Pass thresholds

| Gate | Smoke | Stress | Spike | Soak |
| --- | ---: | ---: | ---: | ---: |
| Exact scheduled arrivals / late drops | exact / 0 | exact / 0 | exact / 0 | exact / 0 |
| HTTP errors / unexpected statuses | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| HTTP p95 / p99 | <=400 / 1000 ms | <=400 / 1000 ms | <=750 / 1500 ms | <=400 / 1000 ms |
| Write p95 / p99 | <=750 / 1500 ms | <=750 / 1500 ms | <=1000 / 2000 ms | <=750 / 1500 ms |
| Health p95 / p99 | <=100 / 250 ms | <=100 / 250 ms | <=150 / 350 ms | <=100 / 250 ms |
| Event-loop lag p99 | <=100 ms | <=150 ms | <=250 ms | <=150 ms |
| WebSocket delivery | >=99% | >=99.99% | >=99.9% | >=99.99% |
| WebSocket relay p95 / p99 | <=100 / 250 ms | <=100 / 250 ms | <=150 / 350 ms | <=100 / 250 ms |

Every load profile also requires minimum HTTP/write/health/relay sample counts, all weighted operations (including PadML soft paths: mastery, recommendations, FSRS, similar, echoes), bounded arrival lateness, stage concurrency at or below configured VUs, 100% WebSocket connection/welcome success, uniquely correlated receiver delivery, zero duplicates/unexpected relays/closes/forced terminations/invalid messages, semantically valid and identical 32-way cold-cache responses, a materially advanced 16-writer hot row, 10/10 healthy recovery probes with an exact integer room count of zero, no idle database transaction, no more than 38 database connections (pad pool default 30 + session pool 8), live process/resource sampling, recovered RSS/file descriptors, a clean captured server shutdown, and zero critical markers or private fields in the complete post-shutdown log.

The HTTP schedule uses stable per-worker IPs and a deterministic weighted mix across health, catalog, browse, problems, games, leaderboards, search, progress, reviews, activity, auth, attempts, matches, and PadML Learn routes (soft-degrade 200 when ML is down). Real WebSocket clients cover many-room connections, player/spectator fanout, relay latency and delivery, planned closure, and recovery while the HTTP workload runs. Set `STRESS_HOCUSPOCUS_URL` (e.g. `ws://127.0.0.1:1234`) to also probe Hocuspocus `/healthz` and the pad collab token path; when unset that probe is skipped.

`npm run stress:rate` is a separate contract mode. It deliberately crosses the configured buckets for general API traffic, room minting, company contact, feedback, client-error capture, credential login, guest creation, secret-token routes, Stripe webhooks, and WebSocket upgrades. Each case proves the exact accepted/refilled boundary, every excess 429, one-token recovery, and an immediate second throttle; `Retry-After` coverage is recorded separately because the current backend does not emit that optional header. Rate mode applies the same sampler, liveness, RSS/file-descriptor, database, recovery, and log gates.

Stress evidence contains aggregate `stress-result.json`, `stress-junit.xml`, and `stress-report.md` outputs plus sanitized local server/SMTP logs and `stress-redaction.json`. Finalization happens only after the API and SMTP sink stop: it records the actual shutdown status and complete log size, rescans critical markers, redacts capability-bearing URLs and machine identifiers, rejects passwords/cookies/database URLs, and SHA-256 hashes every companion artifact. Reports also record the whole-worktree state plus server-binary, harness, route-map, Go, Node, and Bruno provenance.

## Safety and scope

- Functional defaults: `REGRESSION_DB_HOST=127.0.0.1`, API port `18070`, SMTP port `18073`. Stress defaults: `STRESS_DB_HOST=127.0.0.1`, API port `18071`, SMTP port `18072`.
- Custom report paths may be supplied with `REGRESSION_REPORT_DIR` or `STRESS_REPORT_DIR`, but the target must not already exist. Database, API, SMTP, origin, and stress-profile overrides use the corresponding `REGRESSION_*` or `STRESS_*` variables in the runner scripts.
- Proxy-header trust is confined to the disposable process so independent local IP buckets can be exercised deterministically.
- OAuth, live Stripe delivery or checkout, Jobs, PadML, external AI, object storage, and voice providers remain disabled. Their API boundaries are covered only by validation, authentication, local failure contracts, or explicit local stubs; these runs do not claim third-party delivery or provider capacity.
