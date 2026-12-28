# Database files

`backend/db/` is the home for core PostgreSQL migrations (`migrations/`), SQL seeds (`seeds/`), sqlc queries (`queries/`), and their Go `embed.FS` definitions (`embed.go`).

The database lifecycle, migration, seed, Railway, and safety rules are in [docs/DATABASE.md](../../docs/DATABASE.md).

- Core modules live under `backend/db/migrations/` (`base`, `identity`, `platform`, `billing`, `learn`, `collab`, `video`). Add new migrations with `npm run new-migration -- <module> <lower_snake_case>`, which names them `<module>/YYYYMMDDHHMMSS_<name>.sql`; the naming rule and the rename hazard are in [docs/DATABASE.md](../../docs/DATABASE.md#migrations).
- Scope migrations are co-located with their owning modules and registered into `backend/shared/migrate`:
  - `erp/` in `linear-erp/backend/db/migrations/erp/` (see [Embedded Linear ERP schema](../../docs/DATABASE.md#embedded-linear-erp-schema)).
  - `jobs/` in `linear-job/backend/db/migrations/jobs/`.
  - `study_journal/` in `extensions/study-journal/backend/migrations/study_journal/`.
- A database migrated by the retired pre-unification tree is refused, not upgraded in place: see [Databases migrated by the retired tree](../../docs/DATABASE.md#databases-migrated-by-the-retired-tree).
- Run `SEED_CONTENT=1 ./scripts/migrate-db.sh` (or `make db-migrate`) to migrate and seed `DATABASE_URL`.
- Run `make db-check` before committing.
- Use [the restore runbook](../../docs/RUNBOOK-DB-RESTORE.md) for backup recovery.
