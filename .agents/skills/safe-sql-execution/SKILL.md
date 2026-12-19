---
name: safe-sql-execution
description: Provenance-tracked dynamic SQL construction rules using shared/pgkit SafeSQL fragments in Go and sqlc for parameterized queries. Load before writing or editing dynamic SQL strings.
---

# Safe SQL Execution

- Prefer `sqlc` (`backend/db/queries/`) for every static query.
- When table, column, or schema names must be chosen dynamically in Go, NEVER pass raw `string` values into `fmt.Sprintf("SELECT ... %s", table)`.
- Wrap identifiers with `pgkit.QuoteIdent(...)` or `pgkit.QuoteQualifiedIdent(schema, table)` (`backend/shared/pgkit/safesql.go`), and compose fragments with `pgkit.SafeSQL` / `pgkit.JoinSQL` so callers must prove identifier provenance explicitly.
- Keep user values strictly parameterized (`$1`, `$2`, ...); never interpolate raw user data into SQL text.
- Qualify tables explicitly inside sibling suites (`linear_job.*`, ERP suite schemas) and never bypass RLS outside audited helper packages.
