# Database files

`backend/db/` is the single canonical home for PostgreSQL migrations (`migrations/`), SQL seeds (`seeds/`), sqlc queries (`queries/`), and their Go `embed.FS` definitions (`embed.go`).

The database lifecycle, migration, seed, Railway, and safety rules are in [docs/DATABASE.md](../../docs/DATABASE.md).

- `001`–`009` are the unified baseline (Pad, Jobs and the embedded ERP, re-baselined 2026-11-30). Add new migrations under `backend/db/migrations/` with `npm run new-migration -- <lower_snake_case>`, which names them `YYYYMMDDHHMMSS_<name>.sql`; the naming rule and the rename hazard are in [docs/DATABASE.md](../../docs/DATABASE.md#migrations).
- The embedded ERP's schema lives here too: `002_erp_enterprise_schema.sql` and `008_erp_unified_enterprise_pillars.sql`, then ordinary migrations named `YYYYMMDDHHMMSS_erp_<what>.sql` (see [Embedded Linear ERP schema](../../docs/DATABASE.md#embedded-linear-erp-schema)).
- A database migrated by the retired pre-unification tree is refused, not upgraded in place: see [Databases migrated by the retired tree](../../docs/DATABASE.md#databases-migrated-by-the-retired-tree).
- Run `SEED_CONTENT=1 ./scripts/migrate-db.sh` (or `make db-migrate`) to migrate and seed `DATABASE_URL`.
- Run `make db-check` before committing.
- Use [the restore runbook](../../docs/RUNBOOK-DB-RESTORE.md) for backup recovery.
