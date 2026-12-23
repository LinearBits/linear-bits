# Database

PostgreSQL 18 is the system of record for the whole LinearBits platform: accounts, learning
progress and content, entitlements and billing state, Jobs applications and résumés, saved
collaborative work, platform operations, and the embedded Linear ERP. One database, one
migration tree (`backend/db/migrations/`), one ledger (`public.schema_migrations`), one engine
(`backend/shared/migrate`), applied by the Pad API at boot, by `scripts/migrate-db.sh`, and by
`backend/cmd/migrate`. The ERP's own `../linear-erp/backend/cmd/migrate` drives the same engine.

## Unified schema

The tree was re-baselined on 2026-11-30: the 477 migrations that had accumulated since the
first arcade schema were squashed into nine files, `001_platform_extensions_and_schemas.sql`
through `009_platform_defaults_and_cms.sql`, and the overlapping Pad and ERP domains were merged
into shared tables with one tenancy model. Later changes are timestamped migrations after `009`
(see [Migrations](#migrations)).

### Schemas and ownership

| Schema | Owner | Holds |
| --- | --- | --- |
| `public` | Pad API (`backend/internal`) | Identity and access (`profiles`, auth providers, sessions, admin roles, the single platform owner), learning and content (courses, topics, items, problems, progress, memory rooms, pattern cards, `extension_account_storage`, `extension_course_migrations`), interviews and canvases, `yjs_documents`, platform ops (feature flags, analytics telemetry, client errors, retention), the lifecycle ledgers (`schema_migrations`, `seed_runs`, `seed_metadata`), and module tables `ext_<module>_*` |
| `linear_job` | Embedded Linear Jobs (`../linear-job/backend` via `backend/shared/jobcontract`) | Jobs: `jobtrace_*` boards, jobs, applications, AI Apply, mail, saved searches; `employer_*` workspaces; `resumes` and their variants, snapshots and AI cache; the company registry |
| `billing` | Pad API (`backend/internal/domains/commerce/billing`) | Services, entitlements, plans, prices, offers, grants, meters, promo codes, purchases, `stripe_webhook_events` (Pad and ERP, by `source_domain`), `checkout_starts`, `refunds`, `subscription_events`, `erp_revenue_postings`, and the `unified_revenue_ledger` view |
| `kernel` | Embedded ERP | Tenants, companies, users (`users.pad_profile_id` links a LinearBits account), roles, the unified `audit_logs`, `notifications`, `notification_email_outbox` and `notification_preferences`, event outbox, entity revisions |
| `commerce`, `supply`, `finance`, `people`, `crm_ops`, `analytics`, `automation` | Embedded ERP suites (`../linear-erp/backend/internal/suites`) | One schema per suite. `crm_ops` also holds the unified `appointments` and `calendly_*` scheduling, `tickets` and `ticket_comments` (support and product feedback), `documents` (knowledge base and studio articles), and `collab_boards`; `people` holds `employee_certifications`, Learn credentials synced into HR |

Pad code reaches ERP data only through the ERP's ports and the unified tables above; ERP code
never reads Pad's tables except `public.profiles` by link. Every migrated database holds every
schema; `ERP_ENABLED=false` only keeps the ERP runtime off.

### Tenancy and row-level security

Shared tables carry `tenant_id` referencing `kernel.tenants`. Three kinds of tenant exist: the
deterministic **system** tenant (`kernel.system_tenant_id()`, `00000000-0000-4000-8000-000000000001`;
`database.SystemTenantID` in Go) for platform-scoped rows, an auto-provisioned **personal**
tenant per member, and an **organization** tenant per ERP workspace. Every table in a suite
schema that carries `tenant_id` has `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`
(so the table owner is bound too) and one `tenant_isolation` policy:

```sql
USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
```

No session setting reads across tenants: `20261214094616_rls_bypass_role_boundary.sql` removed
the old `app.bypass_rls` escape from every policy, and `scripts/check-migrations.sh` rejects a
later migration that mentions it. Only a role that bypasses row-level security reads across
tenants, so the database is reached through three roles:

- `DATABASE_URL`, the runtime role, is `NOSUPERUSER NOBYPASSRLS` and sees one tenant at a time.
- `OWNER_DATABASE_URL` runs migrations, seeds and backups and owns the `SECURITY DEFINER`
  functions, among them the signup triggers that write a new member's personal tenant. It must be
  a superuser or `BYPASSRLS`; the boundary migration refuses to run otherwise.
- `RLS_BYPASS_DATABASE_URL` is a `LOGIN NOSUPERUSER BYPASSRLS` role with DML only. The Pad API and
  the embedded ERP each open a small pool on it (`RLS_BYPASS_DB_MAX_CONNS`, default 5) for
  cross-tenant work. Production refuses to start without it. Boot checks the role and that it
  reaches the same database as `DATABASE_URL` before migrating, so a wrong URL leaves the schema
  as it was. Elsewhere, a superuser `DATABASE_URL` serves that work itself, and otherwise it fails
  with `ErrNoBypassPool`. The pool carries every cross-tenant path (notification inbox, admin
  audit and revenue scans, erasure, the ERP's outbox, scheduler, logins and platform console), so
  raise `RLS_BYPASS_DB_MAX_CONNS` when those queue.

The compose stack creates both roles when it initializes an empty volume. On a volume created
before the bypass role existed, run the same idempotent script once:
`docker compose exec postgres sh /docker-entrypoint-initdb.d/01-init-roles.sh`.

The Pad pool (`backend/internal/platform/database/db.go`) starts every connection with
`app.tenant_id` set to the system tenant, so platform code reads platform rows without ceremony and scopes member rows by `owner_profile_id` in SQL. The tables
Pad brought into `crm_ops` (the `calendly_*` scheduling tables, `collab_boards`,
`collab_room_bans`, `feedback_saved_replies`, `product_feedback_screenshots`, the feedback digest
tables) carry a second permissive policy, `pad_platform_session`
(`20261201025645_pad_session_access_to_member_tenant_rows.sql`): a session running as the system
tenant may read and write their rows whatever tenant they carry, so the rows Pad stamps with a
member's personal tenant (scheduling event types and availability, bookings, boards) stay
reachable under a `NOSUPERUSER NOBYPASSRLS` runtime role such as the one the compose stack
creates. On `crm_ops.appointments`, which the ERP shares, the grant covers only rows Pad books
(`booking_origin <> 'erp'`). Policies are OR-ed, so `tenant_isolation` still isolates ERP
sessions, which run as an organization or personal tenant. Code that acts for a tenant runs inside
`database.WithTenantTx`, which pins `app.tenant_id` transaction-locally. The few platform-wide
operations (owner audit browsing, notification inboxes, revenue ledgers, GDPR erasure and account
closure across tenants) run on the bypass pool through `database.WithBypassRLSTx` or
`DB.BypassPool`. The ERP's own pool wrapper (`db.RLSPool`) sets the request's tenant per
connection and resets it on release; a scope with no tenant that only a platform operator may use
(`tenant.BypassContext`, a tenant-less `platform_admin`, a pre-onboarding `setup_admin`) runs on
the bypass pool instead, and the packages allowed to build one are listed in
`../linear-erp/backend/internal/quality/rls_bypass_test.go`. `public`, `linear_job` and `billing`
tables are profile-scoped by the application rather than by RLS; the four `billing` tables that
carry `tenant_id` are the exception and follow the suite rule.

### Conventions for new tables

`scripts/db/db-schema-audit.sh` (`make db-schema-audit`) checks a migrated database for these
and fails on any gap; run it against a disposable database after writing a migration.

- Every table has a primary key: `uuid DEFAULT gen_random_uuid()` or `bigint GENERATED BY
  DEFAULT AS IDENTITY` in Pad schemas, text ids in the ERP suites.
- Timestamps are `timestamptz`; `created_at` and `updated_at` are `NOT NULL DEFAULT now()`.
  The tree has no `timestamp without time zone` column.
- Every foreign-key column has a supporting index. A parent delete or update checks every child
  table by that column (account erasure cascades across about a hundred tables and clears every
  `*_by_profile_id` audit stamp), and without an index each check is a sequential scan under the
  parent row's lock. Nullable columns get a partial index, `WHERE <col> IS NOT NULL`, which the
  planner can use for the check and which costs nothing for the rows that are null. Name it
  `<table>_<column>_idx`; constraints are `<table>_<columns>_key`, `<table>_<column>_fkey`,
  `<table>_<what>_check`.
- Do not add an index whose columns are a leading prefix of another index on the same table
  (a btree is read left to right, so the wider one answers the same lookups), and never two
  indexes with the same definition.
- A table in a suite schema carries `tenant_id` and the RLS triple above. Write ERP migrations
  with unqualified suite table names (`users`, not `public.users` or `kernel.users`), so they
  resolve in every `ERP_SUITE_SCHEMAS` layout; `TestSuiteTables_AreNotNamedPublicQualified`
  fails `public.<suite table>`.
- Account data lives with the account: profile-owned rows reference `public.profiles` with
  `ON DELETE CASCADE`, audit stamps with `ON DELETE SET NULL`, and every new table is covered by
  the owning domain's `privacy.Plan` (`backend/internal/platform/privacy`) or, for a module, by its
  `PrivacyPlan()` (see [Extending](EXTENDING.md#5-add-a-backend-api-module--database-migration)).
- Module tables are `public.ext_<module>_*`; a module that only needs per-account JSON uses
  `public.extension_account_storage` through `host.state` instead of a table.
- `SECURITY DEFINER` functions pin `SET search_path`.
- DDL is idempotent (`IF NOT EXISTS`, `DROP ... IF EXISTS`, `ON CONFLICT`), one concern per file,
  no `BEGIN`/`COMMIT` (the engine runs each file in its own transaction with
  `statement_timeout = 0` and `lock_timeout = 15s`). A slow backfill goes in its own migration;
  see the lock guidance under [Railway](#railway).

## Migrations

### Tree layout

`public.schema_migrations.version` is the migration's full basename, with its SHA-256 in
`checksum`. The engine applies the three-digit files first (`001`–`009`, the baseline) and then
the fourteen-digit UTC-timestamped files in order; renaming an applied file orphans its ledger
row and fails the `/readyz` gate described under [Railway](#railway).

- `001_platform_extensions_and_schemas.sql` — extensions (`pgcrypto`, `pg_trgm`, `btree_gist`,
  and `vector` where the server provides it), every schema, the database `search_path`, the
  system tenant and company id functions, the lifecycle ledgers and the `updated_at` trigger
  functions.
- `002_erp_enterprise_schema.sql` — the embedded ERP baseline across `kernel` and the seven
  suites, with `FORCE ROW LEVEL SECURITY`.
- `003_identity_and_access.sql` — `public.profiles`, sessions, OAuth/SSO identities, native
  sign-in, admin roles, the single platform owner constraint, `kernel.users.pad_profile_id`.
- `004_learning_and_content.sql` — courses, topics, items, problems, solutions, memory rooms,
  checkpoints, FSRS progress, study journals, AI coaching, `extension_account_storage`.
- `005_billing_and_revenue.sql` — the `billing` schema.
- `006_jobs_and_resumes.sql` — the `linear_job` schema.
- `007_collab_and_interviews.sql` — interview sessions and participants, problem canvases and
  their versions, `yjs_documents`.
- `008_erp_unified_enterprise_pillars.sql` — the unified pillars listed under
  [Schemas and ownership](#schemas-and-ownership) and their policies.
- `009_platform_defaults_and_cms.sql` — seeded rows: the billing catalog (services,
  entitlements, plans, grant rules), platform defaults and feature-flag baselines, twin item
  aliases, company interview practice templates, and the CMS legal and help pages (`public.pages`;
  `web/src/lib/seo/cmsPagesFromMigrations.ts` replays every `public.pages` write into the
  prerendered shells and `legalParity.test.ts` checks the wording against what is sold).
- `20261201013502_platform_fk_indexes_and_hardening.sql` — the index, RLS and cleanup pass
  the conventions above come from; `20261201013503_erp_drop_duplicate_indexes.sql` — its ERP
  half; `20261201025645_pad_session_access_to_member_tenant_rows.sql` — the
  `pad_platform_session` policies under [Tenancy and row-level security](#tenancy-and-row-level-security).

`backend/db/migrations/` is the single canonical migration tree embedded directly into the Go
service (`backend/db/embed.go`). `make db-check` runs `scripts/check-migrations.sh` and the
numbering tests.

### Writing a migration

```bash
npm run new-migration -- <lower_snake_case_name>   # creates backend/db/migrations/<UTC stamp>_<name>.sql
# edit the migration SQL, then
make db-check
DATABASE_URL=… PLATFORM_ADMIN_EMAIL=… ./scripts/migrate-db.sh   # twice, on a disposable database
DATABASE_URL=… make db-schema-audit
make backend-sqlc-diff                             # when a query in backend/db/queries changed
```

Every table a migration creates needs one owner in
[`backend/db/ownership.yaml`](../backend/db/ownership.yaml): the backend unit
(`domains/<group>/<pkg>`, `platform/<pkg>`) or sibling repository
(`repo:linear-erp`, `repo:linear-job`) that alone reads and writes it. Other code calls the
owner. `go test ./internal/archtest -run TestTableOwnership` fails on an unowned table and on
SQL that touches a table its unit does not own. Today's cross-owner pairs are frozen in
`internal/archtest/testdata/table_ownership_baseline.txt`, which only shrinks: fix a pair, then
rerun with `UPDATE_TABLE_OWNERSHIP_BASELINE=1` to drop it.

Schema changes are expand/contract, because the release still serving reads the old shape while
the next one migrates. Add, backfill and dual-write in one release; drop, rename, truncate or
retype in a later one. `scripts/check-migrations.sh` refuses a migration after
`20261214114923` that drops or renames a table, column or schema, truncates, or changes a
column's type unless a line of its own says why: `-- allow-destructive: <reason>`.

Pad's sqlc (`backend/sqlc.yaml`, checked by `scripts/db/check-backend-sqlc.py`) reads every
migration. The ERP's (`../linear-erp/backend/sqlc.yaml`) lists `001`, `002`, `008` and later
`erp_*` migrations explicitly. If sqlc cannot parse a migration, list a schema-qualified
catalog file with its durable schema changes in the same position. An ERP change is a migration whose name starts
with `erp_` after the timestamp (`npm run new-migration -- erp_<what>`); the ERP's static gates
(`internal/testutil/schemasql`, table ownership, suite boundaries, the FK index gate) read those.
An ERP migration that alters an existing suite table wraps its statements in a `DO` block, as
`20261201101357_erp_forecast_methods_and_ranges.sql` does: sqlc has no `search_path`, so it
cannot resolve the unqualified table in `ALTER TABLE`, and it does not read a `DO` body. The
static gates read the file's text and still see the columns; an sqlc query does not.
Two pending migrations that share a timestamp: regenerate the one that has never been applied.
A migration deleted after it was applied somewhere is recorded in `retiredMigrationVersions`
(`backend/shared/migrate/tree.go`) and in the number lists of `scripts/check-migrations.sh`
in the same change; `scripts/check-migrations.test.mjs` holds the two to each other. The
unified tree has none today.

### Ledger and lifecycle

A run takes the migration advisory lock, reads the ledger, refuses it when it belongs to
another tree (below), enforces the production approval ([Production migration
approval](#production-migration-approval)), verifies the checksum of every applied file against
its embedded copy (`ErrDrift` stops the run), and applies each pending file in its own
transaction, recording the version and checksum. `InspectMigrations` reports `Pending`, `Drifted`,
`Unverified` (rows recorded before checksums) and `Unexpected` (rows no file in the image
explains); `/readyz` fails on any of them, and the admin console and the daily platform report
show the counts. The identity migration reads `PLATFORM_ADMIN_EMAIL` and the optional
`PLATFORM_ADMIN_DOMAIN` through the engine's per-file hook, so both runners require the first
(see [Ownership](#ownership)).

Do not use `make db-resync-checksums` on shared or production databases. That target exists only
for a disposable local database after intentionally editing an already-applied local migration.

### Databases migrated by the retired tree

A database whose ledger records the pre-unification migrations (`001_arcade_schema` through
`470_dojo_level_progress`, `471_erp_baseline`, and the timestamped files that followed) holds a
different schema: the unified tree moved sixteen tables out of `public` into their suite
schemas (`calendly_*`, `collab_room_bans`, `feedback_saved_replies`,
`product_feedback_screenshots`, the feedback digest tables, `stripe_webhook_events`, the
notification outbox and preferences), replaced thirteen tables with unified ones
(`admin_audit_log` → `kernel.audit_logs`; `billing_checkout_starts`, `billing_refunds`,
`billing_subscription_events` → `billing.*`; `calendly_bookings` → `crm_ops.appointments`;
`canvases` and `collab_rooms` → `crm_ops.collab_boards`; `product_feedback` and
`product_feedback_replies` → `crm_ops.tickets` and `ticket_comments`; `studio_articles`,
`studio_article_versions`, `studio_article_tombstones` → `crm_ops.documents`,
`document_versions`, `document_tombstones`; `kernel.erp_stripe_webhook_events` →
`billing.stripe_webhook_events`), and changed five columns from `uuid` to `text`
(`booking_id` on the three booking child tables, `interview_sessions.calendly_booking_id`,
`product_feedback_screenshots.feedback_id`). Tables that kept their name kept every column.

The engine therefore refuses such a ledger: `Migrate` returns `ErrForeignLedger`
(`database.ErrForeignMigrationLedger`) before applying anything when `public.schema_migrations`
records only versions the tree does not know, or has no `version` column at all, and the API
does not become ready. `MIGRATIONS_APPROVED_THROUGH` does not override it, and nothing adopts or
rewrites the old ledger in place.

- **Development, preview and local databases** are disposable: point `DATABASE_URL` at a new
  database (or a new Postgres service) and run the lifecycle; recreate the reserved QA accounts
  with `SEED_TEST_USER_PASSWORD`.
- **A database with data to keep** is cut over with the tooling in
  [`scripts/db-cutover/`](../scripts/db-cutover/README.md), following the runbook below.

#### Cutover runbook

The cutover restores a snapshot of the old database into the new one, moves the restored
schemas aside, applies the unified tree, copies every row across in one transaction, then
seeds and verifies. The old database is never written. Rehearse before the window:

```bash
./scripts/db-cutover/rehearse.sh            # disposable native PostgreSQL 18 with pgvector when installed
```

The rehearsal builds the retired tree from git history, seeds it, adds synthetic accounts that
touch every replaced and moved table (`scripts/db-cutover/fixtures/legacy_fixture.sql`), and
runs steps 3 to 8 below; it ends with `verify.sql` all `PASS` and the schema audit clean. On a
seed-sized database (86 MB dump, 575 tables, about 29,000 rows) the cutover proper takes
about ten seconds: restore 5 s, prepare under 1 s, unified migrations 3 s, copy 2 s, seeds 8 s,
verification under 1 s. Those numbers scale with the dump; run steps 3 to 8 once against a
restored copy of the production snapshot (any scratch database works, the scripts take a
`DATABASE_URL`) and write the measured durations into the change ticket before booking the
window.

The rehearsal uses a fresh loopback cluster and writes its logs and dump to a new run directory in
`.local/db-cutover/`. It falls back to Docker when native PostgreSQL 18 with pgvector is
unavailable. Use `--docker` to choose the container explicitly.

Prerequisites: PostgreSQL 18 `pg_dump` and `pg_restore`; a new, empty database for the unified tree,
on the same Postgres service or a new one;
a role that can `SET session_replication_role` on it (a superuser, or one granted
`GRANT SET ON PARAMETER session_replication_role`), because the copy runs with triggers and
foreign-key checks off and proves integrity afterwards; the same `PLATFORM_ADMIN_EMAIL` and
`PLATFORM_ADMIN_DOMAIN` the old database was migrated with; Go, for the migration CLI.

1. **Announce the window and stop the writers.** Stop the app, any legacy standalone API and relay, and database-writing workers or backup jobs; put the public origin behind maintenance. Nothing may write to the old
   database from here on.
2. **Freeze and take the restore point.** Set `ALTER DATABASE <old> SET
   default_transaction_read_only = on` and terminate remaining source connections after
   stopping writers. Take `pg_dump -Fc --no-owner --no-privileges`, record its hash, and
   validate its archive list. Preserve an encrypted copy off the database volume under a
   distinct cutover prefix before changing the regular backup URL; retain its byte count,
   ciphertext hash and verified object metadata without changing the backup job's retention.
3. **Restore the snapshot into the new database.** `pg_restore --no-owner --no-privileges
   --exit-on-error -d <new>`; the new database now holds the legacy schema and its ledger.
4. **Move the restored schemas aside.** `psql "$NEW" -v ON_ERROR_STOP=1 -f
   scripts/db-cutover/prepare_legacy_schemas.sql` renames every schema to `legacy_<name>`,
   recreates `public`, and moves the extensions back. The engine now sees a fresh database.
5. **Apply the unified tree, migrations only.** `cd backend && DATABASE_URL="$NEW"
   MIGRATIONS_DIR=db/migrations GOWORK=off go run -tags erp_embedded ./cmd/migrate`, with `OWNER_DATABASE_URL` and
   `DATABASE_CONNECTION` unset because either can override `DATABASE_URL` (in production this honours
   `MIGRATIONS_APPROVED_THROUGH`; set it to the latest migration first). Do not run
   `scripts/migrate-db.sh` yet: the seeds come after the copy, so that educator and operator
   edits in the legacy rows win over seeded defaults.
6. **Copy the data.** `psql "$NEW" -v ON_ERROR_STOP=1 -f scripts/db-cutover/legacy_to_unified.sql`.
   One transaction: it either completes and prints the per-phase summary, or rolls back
   entirely and names the first row the unified constraints refused. A value the unified
   `CHECK` constraints do not accept (a feedback kind or booking status outside the unified
   lists, for instance) stops the copy there; map it in `legacy_to_unified.sql` and rerun. The
   copy writes `legacy_cutover.log`, one row per table with legacy and written counts.
7. **Seed.** `DATABASE_URL="$NEW" SEED_CONTENT=1 ./scripts/migrate-db.sh`, then the ERP seed
   as the environment runs it (`../linear-erp/backend/cmd/seed`; `public.seed_metadata` was copied, so
   a bundle the old database had imported is not imported twice).
8. **Verify.** `psql "$NEW" -v ON_ERROR_STOP=1 -At -f scripts/db-cutover/verify.sql
   -v sample_profiles=<uuid,uuid,uuid>` must print all eight expected `PASS` groups: every legacy primary key
   present, every replaced table matched row by row, every foreign key of the unified schemas
   holding, every sequence past its rows, every non-anonymous profile owning a personal
   tenant, owner-scoped rows in their owner's tenant, and the sample accounts keeping every row
   that names them. Then `DATABASE_URL="$NEW" make db-schema-audit`. A `FAIL` means the new
   database is not released; the old one is untouched.
9. **Switch.** Provision restricted API and relay roles on the new database, excluding archived
   schemas and granting owner default privileges only on active schemas. Point the unified app's
   `DATABASE_URL`, `OWNER_DATABASE_URL` and `HOCUSPOCUS_DATABASE_URL` at the target, with the owner
   reserved for migrations, seeds and backups. Verify each runtime role's actual access, then set
   `MIGRATIONS_APPROVED_THROUGH` and deploy `make ship-prod` (`../linear-private/linear-bits/scripts/ship.sh app --env production`). `/readyz` must report no pending, drifted, unverified or
   unexpected migration and the required seeds current. Sign in with the release-test account,
   open a saved canvas, a scheduling link and the admin feedback inbox, and check one Stripe
   webhook replay before lifting the maintenance page.
10. **Roll back before the switch** by restoring the old connection strings and deployment,
    then lifting source read-only only after confirming no target application writes occurred.
    After target services have written, stop writers and reconcile those writes before any
    return to the old database; resetting the old URL alone would discard new data.
11. **Afterwards.** Keep the old database read-only for a week, then drop the `legacy_*`
    schemas from the new one (`DROP SCHEMA legacy_public CASCADE` and so on; `legacy_cutover`
    may stay as the record of what moved) and retire the old service. Update the backup target
    and the restore drill to the new database.

What the rehearsal does not cover: real data volumes (measure on the snapshot), values outside
the unified check constraints, and the application's own reads after the switch, which is why
step 9 names the surfaces to click through.

### Ownership

The identity migration binds the single-owner constraint (`profiles_one_platform_owner_idx`) to
the account named by `PLATFORM_ADMIN_EMAIL`, under `PLATFORM_ADMIN_DOMAIN` when set and the
standard LinearBits domain otherwise, and demotes other full admins to grant-limited admins. It
never creates an account for that address, and it rolls back when the configured owner exists but
is unverified or mismatched. Keep the variable set to the same owner in development and
production. On an existing database, run `scripts/release/check-platform-owner-preflight.sh` first with
`DATABASE_URL` set to the live app database through the target's public TCP
proxy and `PLATFORM_ADMIN_EMAIL` set to its backend value. The read-only check
reports readiness without exposing identities. Changing
`PLATFORM_ADMIN_EMAIL` afterwards without a reviewed forward migration leaves the owner unable to
use owner access.

## Account data, export, erasure and retention

Profile-owned rows reference `public.profiles` with `ON DELETE CASCADE` and audit stamps with
`ON DELETE SET NULL`; GDPR Art. 20 export and Art. 17 erasure run the account-data plan
(`backend/internal/platform/privacy`), in which each domain's `privacy_plan.go` classifies the tables
it owns and `internal/app/privacyplan` fixes the order; the plan tests in
`backend/internal/domains/identity/profile` fail when a table holding a profile id is in no plan, and
a module's `PrivacyPlan()` covers its `ext_*` tables.
The `linear_job` rules come from Jobs (`../linear-job/backend/privacy`, through
`jobcontract.PrivacyPlan`); without Jobs compiled in, erasure follows each `linear_job` foreign key's
`ON DELETE` action instead (cascade deletes, set null scrubs, restrict retains), and export and
retention skip the schema.
The identity domain's own rules live in `backend/internal/domains/identity/profile/erasure_<area>.go`
and `export_<area>.go` and also cover the infrastructure tables no domain owns. `internal/app` builds
one `privacy.Registry` at boot and hands it to the profile repository, the operator anonymize and the
guest purge; registering a plan validates it, so a bad plan fails the boot. Jobs owns its
`linear_job` rules: the `../linear-job/backend/privacy` package registers a `jobcontract.PrivacyPlan`
(erasure, export, retention, connected-app revocation, legacy archive) when Jobs is compiled in, and
`profile.JobsPrivacyPlan` confines it to the `linear_job` schema. A `no_jobs` binary still erases the
schema migrations create: `privacy.SchemaFallback` derives rules from each `linear_job` foreign key
to `public.profiles`. An extension module's plan joins the registry when the module mounts, confined
to its own `public.ext_<module>*` tables.
`extension_account_storage` is exported and erased with the account. Erasure clears
`kernel.users.pad_profile_id` and deactivates ERP login access without deleting ERP accounting,
HR, payroll or audit ledgers; export reads workspace memberships through the same link. Tables
that hold only public aggregates (`linear_job.jobtrace_salary_insight_snapshots`, the
`jobtrace_board_employers` view, `public.analytics_telemetry_logs`, `public.analytics_alert_rules`)
and short-lived codes and tokens are neither exported nor part of a person's erasure.
An erased learner's community comments (`orbit_comments`) are exported first, then unlinked, taken
down and their words overwritten with `[erased]`; the rows stay so thread counts and the moderation
trail add up, and the console cannot restore them. Moderation audit rows (`kernel.audit_logs`,
resource `orbit_comments`) copy the comment into `before_json` and `after_json.comment`; erasure
removes the author's `authorEmail`, `authorName` and `body` there and keeps `profileId`, like
`actor_profile_id`. Migration `20261215050921` applied both to accounts erased earlier.
`kernel.audit_logs` and its archive `kernel.audit_logs_archive` are append-only for the server's
roles: the trigger `public.audit_logs_append_only` lets them clear those fields and the actor's
address, name, IP address and browser, and refuses every other update and every delete. A new
personal column there needs the erasure rule and the trigger changed together. Notes a
coach wrote about a learner (`learning_coaching_notes`) are in that learner's export
(`coaching_notes_about_me`, the coach named by profile id only).

Soft deletes are the rule for member work: a deleted résumé (`linear_job.resumes.deleted_at`)
stays restorable for 30 days before the résumé worker purges it and its stored original;
archiving (`archived_at` on prep plans, interview sessions, learning notes, studio resources)
hides a row and keeps it restorable; studio articles and scripts leave tombstones so a disk
seed never restores a deleted one. `linear_job.resume_ai_cache` rows expire after 14 days,
consented engagement events after 90, digest deliveries and campaign audit rows after 180.

The retention sweeper (`backend/internal/domains/admin/retention`) prunes finished (delivered or
dead-lettered) `crm_ops.calendly_booking_outbox` rows after `NOTIFICATION_OUTBOX_RETENTION_DAYS`,
and purges abandoned guest profiles after `GUEST_PROFILE_RETENTION_DAYS` (default 90, at least 31
because a guest session lasts 30 days): anonymous, active profiles that never registered, with no
address, password, login name, Stripe customer, admin or test flag, linked sign-in identity or
native sign-in code since the cutoff, created and last updated before it. Each runs the account
erasure plan and then its `profiles` row is deleted, one transaction per guest, 10 per batch, up to
`GUEST_PURGE_MAX_PER_PASS` guests a pass (default 500). A guest whose purge fails is recorded in
`public.guest_purge_failures` and the batch goes on: it is skipped for a day after each failure and
for good after three, until an operator deletes its row there; a batch in which every guest failed
is reported as an error. A target that stops at its cap with rows left logs a warning each pass,
and four such passes in a row page the ops alert sink (`retention.backlog.<target>`). A
finished booking notice drops the manage token and the invitee's name and notes at once (the
address and phone stay a day for the recipient cap), and erasing a booker deletes the notices for
bookings they made. Contact-form leads (`company_contact_leads`, linked to no profile, so account
erasure never reaches them) are deleted after `CONTACT_LEAD_RETENTION_DAYS` (default 365, at
least 90). MCP call records (`mcp_audit_logs`) are deleted after `MCP_AUDIT_RETENTION_DAYS`
(default 90, at least 7), and MCP apps with no code or token left (`mcp_oauth_clients`) after
`MCP_CLIENT_RETENTION_DAYS` (default 180, at least 30) since they registered or last refreshed; a
removed app registers again the next time someone connects it.

The Pad API connection pool defaults `max_parallel_workers_per_gather` to `0` to avoid
parallel-query shared-memory exhaustion on Railway. A database with sufficient shared memory can
opt in through an explicit connection-URL parameter. Serial queries can take longer; verify query
latency before increasing parallelism or changing this default. Readiness keeps a two-second
connectivity ping and gives the multi-query migration and seed inspection a separate ten-second
deadline; failed connectivity or invalid lifecycle state still fails readiness.

## Local migrate and seed

```bash
export DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable'
PLATFORM_ADMIN_EMAIL=admin@linearbits.com SEED_CONTENT=1 ./scripts/migrate-db.sh
```

The script:

1. checks migration naming, numbering, and retired versions (`scripts/check-migrations.sh --migrations-only`);
2. applies pending migrations of `backend/db/migrations/` with the Go engine (`go run ./cmd/migrate` in `backend`, with `-tags erp_embedded` when `../linear-erp` is checked out, so it needs Go): under the migration advisory lock, refusing a ledger another tree wrote, checking and recording checksums, then reconciling the ERP suite layout. `OWNER_DATABASE_URL`, when set, is the role that migrates (else `DATABASE_CONNECTION` picks `DATABASE_PUBLIC_URL` or `DATABASE_URL_PRODUCTION`); the script refuses to start when that is a different database (host, port or name) from `DATABASE_URL`, which the seeds use;
3. applies idempotent achievement and JobTrace seeds from `backend/db/seeds/`;
4. applies content, enrichment, and Memory Room seeds from `backend/db/seeds/` when `SEED_CONTENT=1`.

The enrichment seed rewrites pattern cards from the TypeScript content whenever the file changes, except cards an admin created or edited (`pattern_cards.edited_by_admin_at`): those are left alone. An Admin deletion stamps `deleted_at` and `edited_by_admin_at`, so a later seed cannot restore it. Gists and glyphs only fill empty values.

The content seed includes authored notebook dialogue in reading lesson bodies. For existing readings, it adds a missing dialogue only when the warning callout still matches its authored source, preserving other lesson edits and existing dialogue. The lesson API applies the item's access rules before delivering the body; the browser renders dialogue from that delivered body.

The content seed refreshes a built-in item from its source only while that item has no editorial revision (`content_item_revisions.action` other than `created` or `source-sync`), so Content Studio edits are never overwritten. The seed and the pack-catalog apply set `linearbits.content_writer = 'source'` in their transaction, and the revision trigger records their writes as `source-sync`. Updates that change only derived columns (`updated_at`, the `embedding*` columns) record no revision. Migration `20261215055319_pad_content_revisions_ignore_source_sync.sql` reclassified earlier no-op `updated` revisions; any `updated` revision written by an older seed still blocks refreshes for its item, so an operator who wants that item to follow source again reviews its revision history and archives or reverts the editorial change. Item hard deletes answer 409 while learners hold reads, results, bookmarks, notes, drafts or a resume pointer under the item's id: archive it instead.

Pad API startup creates reserved QA accounts `test1@linearbits.com` through `test20@linearbits.com` when `SEED_TEST_USER_PASSWORD` is set in a non-production runtime. Production boots refuse that variable (`APP_ENV` / `GO_ENV` / `ENVIRONMENT` / `RAILWAY_ENVIRONMENT_NAME` = `production` or `prod`). Those rows are marked `profiles.is_test` so admin metrics can exclude them. The password is never stored in SQL; it is hashed from that environment variable and re-synced when the value changes.

Run it twice against a fresh disposable database when validating lifecycle changes; the second run must be clean and idempotent.

## Embedded Linear ERP schema

Pad and the embedded Linear ERP share one PostgreSQL 18 database (`DATABASE_URL`, one `*pgxpool.Pool`), one migration tree and one ledger, `public.schema_migrations`. The ERP's schema is part of `backend/db/migrations`, so every migrated database holds the ERP tables; `ERP_ENABLED=false` only keeps the ERP runtime off. Set `OWNER_DATABASE_URL` when the runtime role is a non-superuser subject to ERP `FORCE ROW LEVEL SECURITY`: migrations then run as that owner, which also owns the ERP's `SECURITY DEFINER` functions, and the runtime role is granted DML only on active schemas afterwards. Schemas beginning `legacy_` or named `cutover` / `cutover_*` remain outside runtime grants; cutovers also revoke public access to archived schemas. Owner-scoped default privileges grant access to future tables, sequences and functions in active schemas. The embedded relay uses `HOCUSPOCUS_DATABASE_URL`, a distinct `NOSUPERUSER NOBYPASSRLS` role granted only the `public.yjs_documents` privileges it needs. The baseline creates the `btree_gist`, `pg_trgm` and `pgcrypto` extensions when they are missing. All three are trusted, so a database owner without superuser can migrate, and every PostgreSQL 18 build ships them.

- **Baseline.** `002_erp_enterprise_schema.sql` (`migrate.ERPBaselineVersion`) and `008_erp_unified_enterprise_pillars.sql` define the embedded ERP tables and the merged enterprise pillars inside the one tree, with the tenancy model under [Tenancy and row-level security](#tenancy-and-row-level-security). The ERP's query-performance view reads `pg_stat_statements` only where the server provides it and answers 503 otherwise. Pad's sqlc runs over `backend/sqlc.yaml`; the ERP generates `dbgen` from `../linear-erp/backend/sqlc.yaml`.
- **Later ERP changes** are ordinary migrations whose name starts with `erp_` after the timestamp (`npm run new-migration -- erp_<what>`), such as `20261201013503_erp_drop_duplicate_indexes.sql`. The ERP's static gates (`internal/testutil/schemasql`, table ownership, suite boundaries, the FK index gate) read `001`, `002`, `008`, and any later `erp_*` migrations. List each migration or its equivalent catalog file in `../linear-erp/backend/sqlc.yaml`. Pad's sqlc run (`scripts/db/check-backend-sqlc.py`) reads every migration.
- **Documents booked from another system**: `invoices.external_source` and `invoices.external_ref` (set together, unique per company) ensure a Linear Learn Stripe charge (`linear_learn_stripe`, the Stripe id) or refund (`refund:<id>`) books one invoice or credit note however often its posting is retried.
- **Pad → ERP bridge ledgers**: `public.erp_learning_sync_watermarks` tracks Learn progress and HR certification catch-up (`people.employee_certifications`), and `billing.erp_revenue_postings` tracks billing money movements booked in the ERP. `billing.unified_revenue_ledger` provides a unified view across Pad Stripe revenue and ERP SaaS invoices for `GET /api/admin/billing/unified-ledger`.
- **Unified webhook ledger**: `billing.stripe_webhook_events` holds the Stripe webhook receipts of both Pad and the ERP (`source_domain` discriminator).
- **Retired settings**: a boot that sets `ERP_DATABASE_URL` (the old separate ERP database) is refused unless `ERP_ENABLED=false`; `RUN_ERP_MIGRATIONS`, `ERP_MIGRATIONS_DIR` and `ERP_MIGRATIONS_TABLE` are ignored with a warning.

`job_postings` and `job_applications` carry `external_source` and `external_id`, unique per workspace where set (`job_postings_external_ref_uidx`, `job_applications_external_ref_uidx`); LinearBits Jobs mirrors its postings and applicants there as `linear_jobs` with its own IDs. The triggers `employees_link_member_*_trg` and `customers_link_member_*_trg` link an employee or customer created with the email of a LinearBits member's account in the same workspace to that account in both directions, keeping any link already set.

The ERP links Pad-authenticated members and platform operators directly through `users.pad_profile_id` and `users.is_platform_operator`, with a nullable `password_hash` (no synthetic emails, dummy password hashes, or mirror tables: `users.pad_profile_id` is the single source of truth). Under GDPR Art. 17 erasure, Pad clears `users.pad_profile_id` and deactivates ERP login access without deleting ERP accounting, HR, payroll, or audit ledgers; GDPR Art. 20 account export reads workspace memberships directly via `users.pad_profile_id`.

Apply every migration and seed idempotently with:

```bash
make db-migrate
# equivalent: ./scripts/migrate-db.sh
```

### ERP seed data and the LinearBits tenant

`../linear-erp/backend/cmd/seed` loads `../linear-erp/backend/db/seed/data/<profile>/` (the platform catalog; `development` adds demo users and the logic-pack stubs) and every shared tenant bundle under `../linear-erp/backend/db/seed/data/tenants/<CODE>/`. The only bundle is `LINEARBITS`, the real LinearBits tenant with the Noor Shop, Totsy Joy and LinearBits Platform companies, stored once for every profile. The development profile upserts a bundle like its own files on every run. Every other profile imports a bundle once: the run inserts it with `ON CONFLICT (id) DO NOTHING` (a clash on any other unique key fails the run), and only after every step, the follow-ups after the main transaction included, has succeeded does it record `seed_metadata` mode `tenant_bundle_imported:<CODE>`. A later run finds that marker, logs `seed.shared_tenant.skipped` and skips every row of the bundle, so a live row a person changed or deleted stays as it is; an import that stopped part way has no marker and is completed by the next run. Outside development, employee links, party balances and workflow tag mappings are filled in only for the bundle rows being imported, the employee links and user roles run with row-level security bypassed like the main transaction, and of the stubs only the published logic revisions (`stub/workflow/code_revisions.json`) are loaded.

Bundle users are the tenant's real staff: `linearbits_member` accounts without a password, on a domain listed in the bundle's reviewed `auth/email-domains.txt`. Signing in through LinearBits links them by verified email (`pad_profile_id`), and `SEED_DEV_USER_PASSWORD` or `SEED_DEMO_USER_PASSWORD` never applies to them. Test, QA and demo accounts, and accounts on any other domain, live in the development-only overlay `../linear-erp/backend/db/seed/data/development/tenants/LINEARBITS/` (`auth/users.json` and `auth/user_roles.json` per scope), which no other profile loads; its fixture accounts take `SEED_DEV_USER_PASSWORD`, and production seeds their employees without an account. Seed files hold no password hashes, POS or gift-card PINs from a live database, tokens, webhook secrets or sessions; the development profile alone sets employee PINs, from `SEED_DEV_EMPLOYEE_PIN` (default `1234`).

**LinearBits Platform** (`LB-PLATFORM`, `companies/LB-PLATFORM/`) keeps the books of Linear Learn's own revenue: Pad billing's Stripe charges and refunds are booked there by the platform revenue poster ([Billing engine](BILLING-ENGINE.md#erp-revenue-postings)). It is a USD company, because every Pad plan, price book and offer charges in USD (`billing.plan_prices.currency`, `billing.offers.currency`), so its invoices hold the amounts Stripe collected without a conversion. Its chart of accounts, posting accounts and 2026 fiscal periods mirror Totsy Joy's, and its default tax zone has no rules: an invoice's total is the charged amount. A database that imported the bundle before this company was added does not get it (the bundle is imported once, insert-only). An operator adds it with the ERP's own company provisioning rather than a migration or a second seed run, so no deploy writes tenant data: in the LinearBits workspace, as its administrator, create a company named LinearBits Platform with code `LB-PLATFORM` and currency USD, leave its country empty (or set a 0% tax rate) so its default tax zone has no rules, and turn on prices including tax. Provisioning loads the standard chart and posting profile (`company.provisioned` → `finance.standard_chart`), the English one, since the company names no country and keeps its books in USD (see [ERP locale packs](#erp-locale-packs)). The poster finds the company by code, so this company and the seeded one book alike; check the company list before creating it, because the poster refuses a code two live companies share until one is renamed. `ERP_PLATFORM_REVENUE_TENANT_CODE` and `ERP_PLATFORM_REVENUE_COMPANY_CODE` name another company.

Refresh a bundle from a database holding the tenant (read-only), with a scratch database migrated to the current schema as the target:

```bash
cd ../linear-erp/backend
SEED_REFRESH_SOURCE_URL='postgres://…/source' go run ./cmd/seed refresh \
  --bundle db/seed/data/tenants/LINEARBITS --tenant-name LinearBits --tenant-code LINEARBITS \
  --keep auth/user_roles.json --target 'postgres://…/scratch' [--dry-run]
```

Each file is matched to the source by row key within its scope: the tenant row, the tenant's users holding an active, undeleted role in the scope, a company's rows, or the tenant's rows. Rows the source no longer has, or has soft-deleted, are removed; one another bundle row still references is kept (soft-deleted when the source soft-deleted it), except accounts and role grants, which always go. New source rows are added with the file's columns, unless another bundle file of the table already holds the row, a profile holds it (catalog rows, development-only accounts), it is a fixture or unreviewed-domain account, a required column is empty in the target schema, or a foreign key names a row nothing the profiles load holds. A kept row takes the source's values only when its `updated_at` is later and something besides `updated_at` differs; an empty source value replaces the file's only for a restore (`deleted_at`, archive columns) or with `--source-wins`, which takes every difference. Credentials are blanked in any key format (`smtp_password`, `apiKey`, `clientSecret`) and in credential or encrypted settings rows. The refresh leaves alone the seed-owned files (the POS ledger the seed reconciles, the logic-pack decision tables and every `stub/` file), files whose rows share no key with the source (another id lineage), columns the seed keeps consistent (`currency`, a user's employee and default company, customer loyalty totals and balances, supplier balances, product barcodes), and maps `tenant_modules` to the catalog's modules by code. It validates every profile on the refreshed files before writing any and refuses the refresh when one fails, keeps each file's layout and row order, and prints kept, updated, added, removed, retained and unmapped rows per file. Refreshing from a database seeded from the bundle changes nothing. `--keep auth/user_roles.json` keeps the owner's tenant-wide admin grant that the development login contract (`TestDevelopmentProfileUserRoleSeedIntegrity`) requires.

### ERP locale packs

A new company's localization comes from the versioned `@linearbits` add-ons in `../linear-erp/addons/`, which `../linear-erp/scripts/generators/build-erp-packs.mjs` embeds in the ERP (`node scripts/generators/build-erp-packs.mjs` in `../linear-erp`; `--check`, part of its `make generated` and CI, fails when an embedded copy differs from the add-on's source). `@linearbits/locale-egypt` becomes `../linear-erp/backend/internal/platform/localepack/egypt.json`. A company is Egyptian when its country is Egypt (`countrydefaults.Lookup`), or when it names no country and keeps its books in EGP (`localepack.ForCompany`). The `company.provisioned` subscribers decide it from the company's stored row when the event is delivered (`localepack.LoadCompany`), not from the event, so they agree with one another, and an event enqueued by an older build or before the company was edited resolves from the company as it is:

- **Chart of accounts.** Its standard chart (loaded on `company.provisioned` by `finance.standard_chart`, or by the `seedChartOfAccounts` function) is the pack's bilingual chart, each account named `Arabic - English`, whatever currency the books are kept in, and its posting profile follows the pack's posting accounts. Other companies keep the English standard chart (`standard_chart.go`). Parents are created before their children, whatever order the chart lists them in.
- **Tax.** The default zone takes the pack's name and country (`Egypt`, `EG`) and charges the pack's VAT rule at its standard rate (14%), also for a company keeping USD books; a rate the owner chose at signup (`sales_tax_rate_chosen`) stands, another rate becoming one rule at that rate and 0% leaving the zone without rules. A rate the platform filled in is the standard rate of the company as it is on delivery (`localepack.StandardSalesTax`: the country's, or the pack's for an EGP company naming no country). A redelivery adds the rules the zone still lacks.
- **Payroll.** `payroll.locale_tax_brackets` adds the pack's income-tax brackets to a new company that has none and keeps its books in EGP: the bands are EGP amounts, so an Egyptian company paying in another currency gets none.

Companies that already exist, the LinearBits tenant's seeded ones included, keep their books. The package README lists the values an accountant still has to confirm.

### ERP industry packs

The same generator turns `@linearbits/industry-packs` into `../linear-erp/backend/internal/platform/industrypacks/packs.json` and into the catalog rows of both seed profiles' `platform/industry_packs.json`; the ERP serves the packs from its embedded copy, not from the database. `GET /api/v1/plugins/packs` lists them with whether each app is on for the caller. `POST /api/v1/plugins/packs/{id}/apply` (`platform` manage, with a company in scope) turns each app on for that company through the plugin toggle, then has the module that installs each bundle kind create it (`industrypacks.Installer`): sales adds receipt templates (the company's default receipt when it has none), and workflow installs built-in workflow templates switched off and built-in business rule templates as drafts. A bundle applies only while the app it works for is on as well as the one installing it (a promotions rule needs promotions, though workflow installs it). Applies to one company run one at a time under an advisory lock, so a double submit finds what the first created. Each app and bundle comes back `applied`, `already_present`, `skipped` with the reason (an app the plan leaves out, a bundle whose app is off, a rule the company wrote itself), or `failed` when an error other than a refusal stopped it (logged; the items before it stay applied), so applying a pack again adds only what is missing. Templates → Industry packs (`/erp/templates/packs`) lists and applies them. The package README lists the bundles the ERP cannot create yet.

### Suite ownership, schemas and cross-suite keys

Every ERP table belongs to exactly one domain suite: the tables plugin manifests declare as entities, plus `../linear-erp/backend/internal/suites/tables.go` for the rest (ledgers, queues, tokens, migration backups). `internal/quality/table_ownership_test.go` replays the ERP's migrations and fails on a table without an owner; `TestSuiteBoundaries_CrossSuiteRawSQLRatchet` fails when a module runs SQL on another suite's table (only the kernel's `tenants`, `companies`, `users` and other platform tables are shared). Data crosses suites through `plugincaps` ports declared as `Uses`. The kernel's `system` module keeps only platform tables: documents, document versions and knowledge-base bookmarks belong to `knowledge` (module code `knowledge_management`), tasks, task templates and comments to `collaboration` (both CRM & Service Operations, and on by default for every workspace like payroll — `shopDefaultOnIDs` — so a workspace with no row for them keeps them), leave types to `hr`, import histories to `export`, template partials to `templates`, and packages to `catalog`. User preferences are account data: `auth` owns `user_preferences`, so the kernel keeps them without the CRM suite. A new company's operational defaults come from their owners in the provisioning transaction (`hr.accounts` for the owner's employee record, `inventory.provisioning` for the main warehouse, `pos.provisioning` for the first register), and only when those suites run.

The ERP baseline creates one schema per suite (`kernel`, `commerce`, `supply`, `finance`, `people`, `crm_ops`, `analytics`, `automation`) and `public.suite_fk_archive`. After every migration run (the Pad API's boot migration with an ERP runtime, `scripts/migrate-db.sh`, `erp-migrate`), `internal/platform/suiteschema` reconciles the database in one locked transaction:

- sets the database `search_path` to `public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation` (the ERP pool and Pad's shared pool also set it per connection), widens `SECURITY DEFINER` functions pinned to `pg_catalog, public`, puts `pg_temp` last in the path of every such function (a caller's temporary table would otherwise stand in for a real one), and gives each suite schema the grants and default privileges `public` has. Unqualified table names resolve wherever a table lives, so code and migrations work in either layout. Write suite tables unqualified: `TestSuiteTables_AreNotNamedPublicQualified` fails Go code and ERP migrations after the baseline that write `public.<suite table>`. With a layout set, reconcile also rewrites the `public.<table>` names that function bodies and trigger arguments keep as text (foreign keys, policies, defaults and views follow a move by themselves);
- **`ERP_SUITE_SCHEMAS`** (unset or `all` for every suite, `none`, or a list such as `automation,analytics`) moves the named suites' tables out of `public` into their schema, and moves a suite back when it leaves the list. Sequences, indexes, RLS policies and grants move with each table. Every suite has its own schema by default; `none` keeps the old all-`public` layout;
- **`ERP_DECOUPLE_SUITE_FKS`** (unset or `0`: off; `1`: on) archives and drops the foreign keys between two suites whose referenced table is not the kernel's (about 130 today, many of them composite company keys, all `NO ACTION` or `SET NULL`), keeping an index on each referencing column. It is off by default because every suite shares one database and the guard below covers only entity-API writes and the module code named there: stock movements, sales, invoices and other module SQL would otherwise write cross-suite references, a product or customer of another company included, that nothing checks. A database decoupled by an earlier default gets its keys back on the next boot (see the end of this item). When decoupled, the entity API enforces them (`internal/platform/refguard`), before a create or update and again on the written row in its transaction (a key column the database generates, or one an update leaves as stored), with the database's own 409 messages: a write pointing at a missing record, and a hard delete of a referenced record, are refused (`SET NULL` keys clear the reference). An update that changes a column those keys reference (a product moved to another company, a variant re-parented) is refused while rows still point at the old values, as the keys' `ON UPDATE NO ACTION` did (`refguard.CheckKeyUpdate`, run by the entity update and the catalog's company move). Module code that writes a decoupled referencing column with its own SQL calls `refguard.CheckWrite` in its transaction (loyalty accounts and ledgers, gift cards). The nightly soft-delete purge (`internal/platform/jobs/retention_purge.go`) goes through the same check row by row for a table those keys reference, and only ever purges ERP-owned tables, so Pad's rows in a shared database are left alone. The guard is bound to the pool at boot before anything else can fail, so it never silently enforces nothing. The purge checks each row at READ COMMITTED, as the database would; an entity-API hard delete runs in its request's REPEATABLE READ transaction, so a reference committed between that transaction's first read and the row lock goes unseen (a narrow window the database's own key closed). Turning it off restores every archived key, `NOT VALID` first and then validated; the log names any key whose rows no longer all match.

A new database gets the full layout on its first migration run (tables are created in `public`, then moved while empty). A database that already holds ERP data in `public` moves on the next boot of a build with this default, so set `ERP_SUITE_SCHEMAS=none` before deploying to one, take a backup (`scripts/migrate-db.sh` policy), and roll the layout out one leaf suite per release: `automation`, `analytics`, `people`, `crmops`, `finance`, `supply`, `commerce`, and `kernel` last; the cross-suite keys stay in the database throughout. To roll back, remove the suite from `ERP_SUITE_SCHEMAS` (or set `none`) and redeploy. `GOWORK=off go -C backend test -tags integration github.com/LinearBits/linear-erp/internal/platform/suiteschema/` moves every suite out and back on a scratch database.

A suite has no migrations of its own: its changes are ERP migrations in `backend/db/migrations`. An unqualified `CREATE TABLE` there lands in `public`, and the reconcile that follows the run moves it to its suite's schema. Generate `docs/entity-schemas.json` against a database whose cross-suite keys are in place (the default): the generator refuses a decoupled one.

Journals cross suites without a shared transaction. Finance owns `journal_post_requests` (schema `finance` by default): one row per dedupe key for a journal another suite asked for that the ledger refused, that waited for finance to be turned on, or whose reversal arrived first (a `cancelled` tombstone, so the late post is skipped). A suite posts through `journalpost.DeferringPost` (finance's post port while finance resolves for the tenant, so a refusal still fails the step) or, for sales journals that must never block a sale, `journalpost.Submit`/`Reverse` over `finance.journal_requests`. A deferred journal is dated when it is requested, not when it finally posts. Tip payouts defer too: with finance off a payout marks its tips paid without a payout journal, and when the ledger posts a request that was deferred or kept pending it enqueues `finance.journal_request_posted` (dedupe key, source type and id, journal id) in the same transaction, which tips uses to fill `payout_journal_id` (a request posted while its caller waits is not reported). When finance is not built or is off for the tenant, the request is an outbox event (`finance.journal_post_requested`, `finance.journal_reverse_requested`) committed with the source record; finance's subscriber files it and the `journal-request-retry` job posts pending rows every five minutes. Post and reverse for one key take one advisory lock and both write the key's row (a direct post records itself as `posted`, without the request body), so under REPEATABLE READ the one that waited fails to serialize and retries on a fresh snapshot instead of acting on a stale read: they end the same way in either order. The job gives up on a request after 50 refusals (about four hours); a person's retry from the Journals page still posts it. A build without finance has no ledger: those events are logged as unroutable. Finance moves goods and drawer cash the same way (`internal/platform/stockpost`): an issued or voided invoice or credit note calls inventory's invoice stock port, and a voided settlement's cash refund calls POS, in finance's transaction while they resolve; otherwise the request goes on the outbox (`inventory.invoice_stock_requested`, `pos.register_cash_requested`), and inventory or POS applies it in its own transaction (skipped for a tenant with the module off). Both are idempotent per document and idempotency key. A void can reach inventory before the issue it reverses (a failed delivery retries later, or the void runs directly while the issue waits): every invoice stock operation first upserts the document's `invoice_stock_documents` row, so concurrent ones serialize even under REPEATABLE READ, and a void that finds nothing to reverse marks the row voided so the late issue moves nothing.

## Verification

```bash
make db-check
DATABASE_URL="$DATABASE_URL" SEED_CONTENT=1 ./scripts/migrate-db.sh   # twice; the second run must be a no-op
DATABASE_URL="$DATABASE_URL" make db-schema-audit
```

`make pad-api-check` runs formatting, vet, build, and the migration, seed, and API tests against a disposable Postgres 18 database, using the production server's build tags (`erp_embedded ext_study_journal jobs_embedded`); `TestMigrationAndSeedLifecycle` and `TestMigrateRefusesAnotherTreesLedger` in `backend/internal/platform/database` are the engine's integration proof.

Do not use `db-resync-checksums` on shared or production databases. That target exists only for a disposable local database after intentionally editing an already-applied local migration.

## Railway

The unified `linearbits-app` service references Railway Postgres and keeps `RUN_CONTENT_SEED=true` and the required operational seed flags. The collab relay uses the same `production` environment's PostgreSQL service for Yjs persistence. Native Jobs identity, applications, résumés, export, and erasure use the primary database's `linear_job` schema. Keep `MIGRATIONS_APPROVED_THROUGH` explicit and use `scripts/migrate-db.sh` rather than ad-hoc production SQL.

When a release changes `backend/db/migrations/` or any seed in
`backend/db/seeds/`, take the restore point with a scoped Railway SSH tunnel
or the target Postgres public TCP proxy. Set `DEPLOY_DATABASE_BASE_REF` to the
exact previously deployed Pad SHA. An absent or unverifiable base requires the
snapshot. PostgreSQL 18 `pg_dump` creates a nonempty custom-format snapshot.
PostgreSQL 18 `pg_restore --list` must find restorable objects, and the gate
must restore it into a uniquely named scratch database before any upload.
The release manifest records snapshot identity and verification evidence.
See the [database restore runbook](RUNBOOK-DB-RESTORE.md#enabling-the-pre-deploy-snapshot).

### Migrations are a release step

`server --migrate-only` applies pending migrations from the new image and exits. Railway runs it as the app service's pre-deploy command (`preDeploy` in linear-private's `railway.ts`), before any traffic moves. It applies them behind `MIGRATIONS_APPROVED_THROUGH`, runs the embedded ERP's suite reconcile, the achievement seed and the enabled content and Jobs seeds, and grants the runtime roles. A failure stops the deploy, and the previous release keeps serving. With `RUN_MIGRATIONS=false` the server only checks the ledger: in production it refuses to start while a migration is pending. With `RUN_MIGRATIONS=true` boot repeats the step, which is how local development and single-unit installs migrate.

Migrations run while the previous API keeps serving, and its Jobs workers keep writing `linear_job` tables. A migration that locks such tables takes every table lock it needs first, in the strongest mode it will need, so nothing is upgraded later (an `EXCLUSIVE` lock upgraded by `ALTER TABLE` deadlocked against an ingest upsert). Take it with a short `lock_timeout` wait and retry on `lock_not_available` or `deadlock_detected`, with a short retry loop around the lock; `NOWAIT` never makes autovacuum yield. Put a slow backfill in its own migration under `EXCLUSIVE`, so reads continue while it runs. The backend health check allows 300 seconds for boot. Time a backfill on a restored snapshot before release.

### Production migration approval

The release step migrates before the new image serves, so the restore point has
to exist before the deploy starts. `scripts/pre-deploy-database-gate.sh` is the one
implementation of that gate. The private `ship.sh app --env production` script
sources it. Take the restore point and deploy in one step through the private
SSH tunnel or the public proxy for the `production` environment.

```bash
BACKUP_DATABASE_RAILWAY_SSH=1 \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

The private path uses the app's owner connection to the exact logical database
and requires a registered Railway SSH key. With a public proxy, combine the
target Postgres proxy host and port with the database name from the live app's
`DATABASE_URL`. The gate verifies both before using the URL.

```bash
BACKUP_DATABASE_URL='<production Postgres public proxy URL for the live app database>' \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

The API enforces the same decision on its own, for a deployment no script
started. In production it lists the embedded migrations missing from
`public.schema_migrations` under the migration advisory lock, before applying
any. If that list is not empty, `MIGRATIONS_APPROVED_THROUGH` must cover it:

- a number (`9`) approves every pending three-digit migration numbered at or below it;
- a migration name (`20261201013502_platform_fk_indexes_and_hardening`, with or without `.sql`)
  approves every pending migration that sorts at or before it, and must name a
  migration the release actually embeds — a typo approves nothing.

Otherwise startup fails with `pending migrations are not approved`, naming the
first and last pending migration and the value to set; no migration is applied
and the previous deployment keeps serving. When nothing is pending the variable
is ignored, so it can stay at its last value between schema releases. The
deploy scripts set it after their gate takes a snapshot; a human sets it by hand
only for a push-built deployment, after taking the restore point. "Production"
here means `RAILWAY_ENVIRONMENT_NAME`, `APP_ENV`, `GO_ENV` or `ENVIRONMENT` is
`production`/`prod`; local runs migrate unprompted. Seeds are not covered by the
variable — only the private deploy script's snapshot gate sees a seed change. The ERP's
migrations count like any other pending migration (`20261204014132_erp_ml_schema`
includes the `ml` schema); approving the latest timestamped migration covers the
whole tree. `backend/cmd/migrate` and `scripts/migrate-db.sh` apply the same gate when
their environment names itself production. A ledger written by the retired tree
is refused before this check and is not approvable (see [Databases migrated by
the retired tree](#databases-migrated-by-the-retired-tree)).

After the backend deployment reaches `SUCCESS`, the release gate waits for API `/readyz` to match the manifest's backend source SHA, required migration maximum, and current required-seed checksums/source digests. The complete verified lifecycle response and origin are stored in the release manifest; a stale source, migration, or seed blocks the release.

## Verified résumé object sources

A verified private object in media storage (`public.user_files`, linked from
`linear_job.resumes.original_file_id`) may replace `resumes.file_bytes` while `file_size_bytes` is
kept; `original_file_verified_at` and its partial index bound the backfill. The application
releases bytes only after an authenticated object read verifies size and checksum against the
matching database row; no ad-hoc SQL compaction is safe. Retain and test private-object recovery
separately from relational backup restoration. PostgreSQL may reuse the released space rather than
immediately shrinking its volume; observe autovacuum and backup size before reducing provisioned
storage.

One current-day upload-counter row per profile enforces the 512 MiB / 64-source retained quota
through the per-owner advisory-lock namespace. It includes trash in the aggregate, checks inserts
and increased source sizes, and leaves existing oversized accounts readable while preventing
further growth. Preview, upload and explicit reprocessing reserve daily bytes and attempts
atomically; old-day requests cannot move the counter backward after a rollover.
