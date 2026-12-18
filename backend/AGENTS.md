# Backend API agent instructions

Follow the root [AGENTS.md](../AGENTS.md) and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). This file routes Go API work to the right checks and records non-deducible traps.

## Task → doc / skill / command

| Task | Load / read first | Focused check |
| --- | --- | --- |
| Go style, errors, naming | `../.agents/skills/golang-code-style/SKILL.md` | `GOWORK=off go -C backend vet ./...` |
| Goroutines, channels, locks | `../.agents/skills/golang-concurrency/SKILL.md` | `GOWORK=off go -C backend test -race <pkg>` |
| Go unit & integration tests | `../.agents/skills/golang-testing/SKILL.md` | `GOWORK=off go -C backend test <pkg> -count=1` |
| Routes, auth, staff & entitlement guards | `shared/httproute/README.md` | `GOWORK=off go -C backend test ./internal/app -run 'TestRoute'` |
| Migrations, seeds, sqlc, ownership | `../docs/DATABASE.md`, `db/OWNERSHIP.md`, `../.agents/skills/supabase-postgres-best-practices/SKILL.md` | `make backend-sqlc-diff && bash scripts/check-migrations.sh` |
| Dynamic SQL / raw fragments | `../.agents/skills/safe-sql-execution/SKILL.md`, `shared/pgkit/` | `GOWORK=off go -C backend test ./shared/pgkit` |
| Generated TS wire types | `cmd/gen-api-types/` | `GOWORK=off go -C backend run ./cmd/gen-api-types --check` |
| Cross-repo seams (`erpcontract`, `jobcontract`) | `shared/erpcontract/`, `shared/jobcontract/`, `internal/domains/enterprise/erpbridge/README.md` | `make erp-arch jobs-arch` |
| Security review | `../.agents/skills/security-audit/SKILL.md` | `golangci-lint run` (via `backend/.golangci.yml`) |

## Non-deducible traps

- **Table ownership is enforced.** Every migration table needs a single owner in `db/ownership.yaml`; `internal/archtest/table_ownership_test.go` blocks new cross-owner queries.
- **Env reads stay in `internal/platform/config`.** `internal/archtest/env_reads_test.go` freezes remaining direct `os.Getenv` / `os.LookupEnv` / `os.Environ` calls.
- **Constructors, not `Set*` mutators.** `internal/archtest/layering_test.go` ratchets `Set*` setters, `db == nil` fallbacks, package-level mutable state, and `map[string]any` responses.
- **Build profiles (`full` vs `oss`).** `LINEARBITS_PROFILE=oss` compiles with `-tags "no_erp ext_study_journal no_jobs"` without sibling checkouts. Keep host imports behind `shared/erpcontract` and `shared/jobcontract`.
- **SQL is generated from `db/queries/`.** Never hand-edit `sqlc` output; run `sqlc generate` and verify with `make backend-sqlc-diff`.
- **Privacy registry.** Every domain owning user data registers its `privacy.Plan` in `privacy_plan.go`, wired by `internal/app/privacyplan`.
