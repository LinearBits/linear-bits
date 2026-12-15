# Schema ownership note

`backend/db/` is the canonical home for Pad API SQL migrations (`migrations/`), embedded seeds (`seeds/`), and sqlc queries (`queries/`). `scripts/check-migrations.sh` enforces migration naming, numbering, and seed presence.

Who owns each table is machine-readable in [`ownership.yaml`](ownership.yaml): one backend unit
or sibling repository per table, enforced by `internal/archtest/table_ownership_test.go` against
a shrink-only baseline of today's cross-owner SQL. The notes below explain the less obvious
placements.

- Billing: the catalog and revenue tables belong to `domains/commerce/billing`; the grant and
  meter ledgers belong to `domains/commerce/entitlement`, the engine that writes them. Pad code
  that reads ERP suite schemas (`crm_ops`, `kernel`) is baselined, to be replaced by calls
  through `shared/erpcontract`.
- The Pad tables that live in `crm_ops` (scheduling, boards, room bans, feedback replies and
  screenshots, feedback digests) belong to their Pad units, not the ERP.

- `linear_job` belongs to the Jobs vertical (`../linear-job-oss/backend`, `github.com/LinearBits/linear-job`,
  injected via `-tags jobs_embedded` through `backend/shared/jobcontract`) serving Learn's
  `/jobs` surface (`../linear-job-oss/web/apps/jobs`). Its schema is `006_jobs_and_resumes.sql`; later Jobs
  changes are ordinary timestamped migrations in `backend/db/migrations/`.
- The standalone `linear-pad-jobs` service keeps its own database and accounts until it is
  retired. Nothing is copied between the two databases.
- `seeds/jobtrace_seed.sql` upserts the curated tech-company ATS boards and inserts the
  verified catalog (~2,300 tech employers; never overwrites an existing row); the backend
  applies it on boot when `RUN_JOBTRACE_SEED` is set, and `scripts/migrate-db.sh` applies it
  on every run. It needs the ingest source and settings tables that `006` creates
  (`jobtrace_source_config`, `jobtrace_ingest_settings`).
- Learn notification mail lives in `kernel.notification_email_outbox` and
  `kernel.notification_preferences` (`008_erp_unified_enterprise_pillars.sql`). Jobs and
  employer mail use the `linear_job` outbox, drained by the always-on transactional Jobs
  workers (ingest and AI spend need `JOBS_INGEST_ENABLED`).
- `jobtrace_jobs.role_category` is backfilled and reclassified by the IT sweep (Go classifier).
