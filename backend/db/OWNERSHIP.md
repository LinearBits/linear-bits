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
- Ten shared `kernel.*`/`crm_ops.*` tables carry a Pad-side owner in `ownership.yaml` for OSS
  (`-tags no_erp`) and embedded mode, while ERP also writes tenant-scoped rows to them under RLS:
  - `kernel.audit_logs` → `platform/audit`
  - `kernel.notification_email_outbox`, `kernel.notification_preferences` → `platform/notificationemail`
  - `kernel.notifications` → `domains/enterprise/notifications`
  - `crm_ops.tickets`, `crm_ops.ticket_comments` → `domains/enterprise/feedback`
  - `crm_ops.appointments` → `domains/career/calendly`
  - `crm_ops.documents`, `crm_ops.document_versions`, `crm_ops.document_tombstones` → `domains/admin/youtubestudio`
- `public.seed_runs` belongs to `platform/database` (the boot migration/seed ledger), and domain
  seeders call `database.DB` / `database` helpers instead of querying it directly.
- Account identity (`public.profiles`) belongs to `domains/identity/profile`. Admin/engagement
  reporting, settings, referral, comp-invitation, and purge-failure tables belong to
  `domains/admin/admin` and `domains/admin/engagement`.
- Game catalog/match/room tables belong to `domains/learning/games`, prep plans and templates
  (`prep_plans`, `plan_templates`, `plan_template_items`) belong to `domains/learning/prep`,
  auth exchange/OAuth/OTP tables belong to `domains/identity/auth`, voice jobs belong to
  `domains/career/voiceclone`, `quiz_choices`/`story_regions` belong to `domains/learning/content`,
  and learner progress/notes/drafts/enrollments/study-groups/memory-decay/memory-house-tours/study-events
  tables belong to `domains/learning/learning`.

- `linear_job` belongs to the Jobs vertical (`../linear-job/backend`, `github.com/LinearBits/linear-job`,
  injected via `-tags jobs_embedded` through `backend/shared/jobcontract`) serving Learn's
  `/jobs` surface (`../linear-job/web/apps/jobs`). Its schema is `006_jobs_and_resumes.sql`; later Jobs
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
