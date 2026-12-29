# Schema ownership note

`backend/db/` is the canonical home for SQL migrations (`migrations/<module>/`), embedded seeds (`seeds/`), and sqlc queries (`queries/`). `scripts/check-migrations.sh` enforces migration naming, numbering, and seed presence.

Who owns each table is machine-readable in [`ownership.yaml`](ownership.yaml): one backend unit
or sibling repository per table (`erp` defaults to `repo:linear-erp`, `jobs` defaults to `repo:linear-job`, `billing` defaults to `domains/commerce/billing`), enforced by `internal/archtest/table_ownership_test.go` against
a shrink-only baseline of today's cross-owner SQL. The notes below explain the less obvious
placements.

- Zero application tables live in `public`; `public` holds only PostgreSQL extensions and `public.schema_migrations`.
- Unified identity lives in `identity` (`identity.users` `uuid` PK, sessions, auth providers, `identity.user_roles`, `identity.platform_owner_policy`, `identity.user_files`), owned by `domains/identity/profile` and `domains/identity/auth`. Cross-schema foreign keys are disallowed; cross-business references are `uuid`/`text` identifiers enforced by owners and privacy plans.
- Billing: catalog, accounts (`billing.accounts`), subscriptions, offers, promos, and revenue tables belong to `domains/commerce/billing`; grant and meter ledgers (`billing.grants`, `billing.meter_ledger`, `billing.meter_balances`) belong to `domains/commerce/entitlement`.
- Platform operational tables live in `platform` (`platform.audit_logs` → `platform/audit`; `platform.notifications` → `domains/enterprise/notifications`; `platform.notification_email_outbox`, `platform.notification_preferences` → `platform/notificationemail`; `platform.feedback_tickets`, `platform.feedback_ticket_comments`, `platform.feedback_saved_replies` → `domains/enterprise/feedback`; `platform.erp_learning_sync_watermarks`, `platform.feature_flags`, `platform.site_config`, `platform.seed_runs`, `platform.seed_metadata`, etc.).
- Collab and scheduling tables live in `collab` (`collab.appointments`, `collab.calendly_*` → `domains/career/calendly`; `collab.collab_profiles`, `collab.collab_room_bans` → `domains/collab/collab`; `collab.collab_boards` → `domains/collab/canvas` & `domains/collab/collab`; `collab.interview_sessions` → `domains/career/interview`; `collab.yjs_documents` → `domains/collab/collab`).
- Learning & CMS tables live in `learn` (`learn.courses`, `learn.problems`, `learn.items`, `learn.problem_progress`, `learn.articles` → `domains/admin/youtubestudio`, `learn.credentials`, `learn.ext_study_journal_entries`, etc.).
- Video tables live in `video` (`video.youtube_*`, `video.voice_*` in Pad and the 17 standalone `linear-video` studio tables owned by `repo:linear-video`).
- `erp` is a single unified business schema belonging strictly to `repo:linear-erp` (`erp.tenants`, `erp.companies`, `erp.workspace_members`, `erp.user_roles`, `erp.ml_predictions`, ERP commerce/supply/finance/people/crm/analytics/automation tables, `erp.audit_logs`, `erp.notifications`). `erp.workspace_members` uses a `uuid` PK with nullable `user_id` linking to `identity.users(id)`.
- `jobs` belongs to the Jobs vertical (`../linear-job/backend`, `github.com/LinearBits/linear-job`, injected via `-tags jobs_embedded` through `backend/shared/jobcontract`) serving Learn's `/jobs` surface (`../linear-job/web/apps/jobs`).
- `../linear-job/backend/db/seeds/jobtrace_seed.sql` supplies the employer catalog. Jobs-enabled builds embed it for `RUN_JOBTRACE_SEED`. The migration script reads the sibling catalog when the Jobs module is enabled.
