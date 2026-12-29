# Backend API agent instructions

Follow the root [AGENTS.md](../AGENTS.md) and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). This file routes Go API work to the right checks and records non-deducible traps.

## Task → doc / skill / command

A skill marked *local* is ignored by Git, so a fresh clone does not have it. Use it when `../.agents/skills/<name>/SKILL.md` exists.

| Task | Load / read first | Focused check |
| --- | --- | --- |
| Go style, errors, naming | `.golangci.yml`, `golang-code-style` skill (local) | `GOWORK=off go -C backend vet ./...` |
| Goroutines, channels, locks | `shared/safe/`, `internal/app/worker.go`, `golang-concurrency` skill (local) | `GOWORK=off go -C backend test -race <pkg>` |
| Go unit & integration tests | `../docs/TESTING.md`, `golang-testing` skill (local) | `GOWORK=off go -C backend test <pkg> -count=1` |
| Routes, auth, staff & entitlement guards | `shared/httproute/README.md` | `GOWORK=off go -C backend test ./internal/app -run 'TestRoute'` |
| Migrations, seeds, sqlc, ownership | `../docs/DATABASE.md`, `db/OWNERSHIP.md`, `supabase-postgres-best-practices` skill (local) | `make backend-sqlc-diff && bash scripts/check-migrations.sh` |
| Dynamic SQL / raw fragments | `../.agents/skills/safe-sql-execution/SKILL.md`, `shared/pgkit/` | `GOWORK=off go -C backend/shared test ./pgkit` |
| Generated TS wire types | `cmd/gen-api-types/` | `GOWORK=off go -C backend run ./cmd/gen-api-types --check` |
| Cross-repo seams (`erpcontract`, `jobcontract`) | `shared/erpcontract/`, `shared/jobcontract/`, `internal/domains/enterprise/erpbridge/README.md` | `make erp-arch jobs-arch` |
| Security review | `../docs/ARCHITECTURE.md#security-boundary`, `../SECURITY.md`, `security-audit` skill (local) | `make backend-lint` (rules in `backend/.golangci.yml`) |

## Non-deducible traps

- **Table ownership is enforced.** Every migration table needs a single owner in `db/ownership.yaml`; `internal/archtest/table_ownership_test.go` blocks new cross-owner queries.
- **Env reads stay in `internal/platform/config`.** `internal/archtest/env_reads_test.go` freezes remaining direct `os.Getenv` / `os.LookupEnv` / `os.Environ` calls.
- **Constructors, not `Set*` mutators.** `internal/archtest/layering_test.go` ratchets `Set*` setters, `db == nil` fallbacks, package-level mutable state, `map[string]any` responses, and `config.Load*()` calls in `internal/domains` (load once at boot in `internal/app`, inject through the constructor).
- **Outbound HTTP goes through `shared/egress`.** `egress.NewClient` carries the request id to the upstream and records per-upstream call metrics; `internal/archtest/bare_http_client_ratchet_test.go` freezes the bare `http.Client{}` literals that remain.
- **God packages are frozen.** `internal/archtest/package_size_ratchet_test.go` caps production files (60) and `Handler` methods (100) per package under `internal/`; the packages already past that may only shrink. Split by capability instead.
- **Build profiles (`full` vs `oss`).** `LINEARBITS_PROFILE=oss` compiles with `-tags "no_erp ext_study_journal no_jobs"` without sibling checkouts. Keep host imports behind `shared/erpcontract` and `shared/jobcontract`.
- **SQL is generated from `db/queries/`.** Never hand-edit `sqlc` output; run `sqlc generate` and verify with `make backend-sqlc-diff`.
- **Privacy registry.** Every domain owning user data registers its `privacy.Plan` in `privacy_plan.go`, wired by `internal/app/privacyplan`.
