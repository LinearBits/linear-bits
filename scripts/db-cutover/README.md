# Legacy → unified database cutover

Tooling for moving a database that the retired pre-unification migration tree
built onto the unified tree (`backend/db/migrations/001`–`009` and later). The runbook,
the order of the steps and the operator decisions live in
[docs/DATABASE.md](../../docs/DATABASE.md#databases-migrated-by-the-retired-tree);
this directory holds the executable parts:

| File | Step | Runs on |
| --- | --- | --- |
| `prepare_legacy_schemas.sql` | Move the restored legacy schemas aside (`public` → `legacy_public`, …) | the target database, after `pg_restore` |
| `legacy_to_unified.sql` | Copy every legacy row into the unified tables, in one transaction | the target database, after the unified migrations and before the seeds |
| `verify.sql` | Prove the copy: primary keys, replaced tables row by row, every foreign key, sequences, tenants, per-account counts | the target database, after the cutover |
| `fixtures/legacy_fixture.sql` | Synthetic accounts and rows in the legacy schema for the rehearsal | the legacy rehearsal database only |
| `rehearse.sh` | The whole sequence on a disposable PostgreSQL 18 instance, timed | a laptop with Go and native PostgreSQL 18 with pgvector or Docker |

```bash
./scripts/db-cutover/rehearse.sh          # builds, migrates, cuts over, verifies, cleans up
./scripts/db-cutover/rehearse.sh --keep   # leaves the loopback instance and worktree for inspection
./scripts/db-cutover/rehearse.sh --docker # explicitly select the container
```

Each run keeps its logs and dump in a new directory under `.local/db-cutover/`
(or `CUTOVER_OUT_DIR`). Set `LINEAR_TEST_POSTGRES_BIN` when the native PostgreSQL
18 binaries are outside the standard search paths. To reuse a kept Docker
legacy database, run with `--skip-legacy-build`. The existing container stays
running and the rehearsal creates a new target database.

Never point these scripts at a live database that still serves traffic; the
runbook takes the restore point and the read-only window first.
