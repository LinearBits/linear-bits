# Database cutover scripts (`legacy -> v1` & `v1 -> v2`)

Tooling for cutting over between schema generations:
1. **`v1 -> v2` per-business schema cutover** (current): moves v1 (`public`/`kernel`/`linear_job`/ERP suite schemas) onto the 8-schema v2 layout (`identity`, `platform`, `billing`, `learn`, `jobs`, `erp`, `collab`, `video`), unifying accounts into `identity.users`, separating shared pillar tables, and preserving 0 application tables in `public` (only extensions + `public.schema_migrations`).
   - `prepare_v1_schemas.sql` — renames v1 schemas aside (`public -> legacy_public`, `kernel -> legacy_kernel`, etc.) and recreates clean `public` + extensions.
   - `v1_to_v2.sql` — migrates every row in one atomic transaction into `identity`, `platform`, `billing`, `learn`, `jobs`, `erp`, `collab`, and `video`.
   - `verify_v2.sql` — verifies primary keys, row counts, 0 application tables in `public`, 0 cross-schema FKs, `identity.users` unification, and sequence watermarks.
   - `rehearse_v1_to_v2.sh` — end-to-end PG18 rehearsal (`MIGRATION_MODULES=all` and `shop`).

2. **Pre-unification (`legacy -> unified v1`, historical reference)**:

| File | Step | Runs on |
| --- | --- | --- |
| `prepare_legacy_schemas.sql` | Move restored pre-unification schemas aside (`public` → `legacy_public`, …) | the target database, after `pg_restore` |
| `legacy_to_unified.sql` | Copy legacy rows into the unified tables | the target database, after migrations and before seeds |
| `verify.sql` | Prove the copy row by row | the target database, after the cutover |
| `fixtures/legacy_fixture.sql` | Synthetic rehearsal fixture | the legacy rehearsal database only |
| `rehearse.sh` | Rehearsal on a disposable PostgreSQL 18 instance | a laptop with Go and PostgreSQL 18 / Docker |

```bash
./scripts/db-cutover/rehearse_v1_to_v2.sh  # rehearses v1 -> v2 on a disposable PostgreSQL 18 instance
```

Never point cutover scripts at a live database that still serves traffic; always take the restore point and read-only window first. See [docs/DATABASE.md](../../docs/DATABASE.md).
