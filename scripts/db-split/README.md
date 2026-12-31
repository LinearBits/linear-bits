# Database Split Cutover Tooling (`linear_core` -> Per-Service PostgreSQL 18)

Tooling for splitting the modular unified database into four standalone PostgreSQL 18 databases without losing rows, Stripe webhook idempotency records, migration ledger history, or sequence watermarks:

- `linear_core` (`CORE_DATABASE_URL`): `identity`, `platform`, `billing`, `collab`, `video`
- `linear_learn` (`LEARN_DATABASE_URL`): `learn` (including `ext_study_journal_*`)
- `linear_erp` (`ERP_DATABASE_URL`): `erp` (plus `billing.stripe_webhook_events WHERE source = 'erp'`)
- `linear_jobs` (`JOBS_DATABASE_URL`): `jobs`

## Files

- [`cutover.sh`](cutover.sh) — runs preflight & outbox drain checks, applies target migrations (`MIGRATION_MODULES={learn,erp,jobs}`), copies schema data & filtered `public.schema_migrations` entries atomically per database, runs `sequence-reset.sql`, verifies parity with `verify-parity.mjs`, and locks the retired schemas read-only in `linear_core`.
- [`sequence-reset.sql`](sequence-reset.sql) — advances every sequence (`SERIAL` and `GENERATED AS IDENTITY`) in `learn`, `erp`, and `jobs` past `MAX(<column>)`.
- [`verify-parity.mjs`](verify-parity.mjs) — proves exact table count, row count, ERP Stripe webhook merge, migration ledger, and sequence watermark parity across all four databases.
- [`verify-parity.test.mjs`](verify-parity.test.mjs) — offline unit tests for the parity checker and SQL generators.

## Usage

Always validate a disposable snapshot with `--dry-run` before running `--execute` during a scheduled maintenance window:

```bash
export CORE_DATABASE_URL="postgres://..."
export LEARN_DATABASE_URL="postgres://..."
export ERP_DATABASE_URL="postgres://..."
export JOBS_DATABASE_URL="postgres://..."

./scripts/db-split/cutover.sh --dry-run
./scripts/db-split/cutover.sh --execute
```

To verify parity independently at any time after cutover:

```bash
node scripts/db-split/verify-parity.mjs \
  --core "$CORE_DATABASE_URL" \
  --learn "$LEARN_DATABASE_URL" \
  --erp "$ERP_DATABASE_URL" \
  --jobs "$JOBS_DATABASE_URL"
```

## Rollback during retention window

During the retention window (`REVOKE INSERT, UPDATE, DELETE, TRUNCATE` on `learn`, `erp`, `jobs` inside `linear_core`), traffic can be pointed back to `linear_core` by restoring write grants to `$CORE_APP_DB_ROLE` (default `linear_pad_app`) and routing Cloudflare `platform-edge` origins back to the unified service. Never drop `learn`, `erp`, or `jobs` from `linear_core` until the retention window closes.
