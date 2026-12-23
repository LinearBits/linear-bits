# Runbook: restore the production database

The production Postgres holds every paying customer's subscription state and
every learner's progress. This is the procedure for getting it back.

**Read this before you need it.** A backup nobody has restored is a hypothesis.

## What exists

| Layer | Covers | Where |
| --- | --- | --- |
| Railway native backups | Railway-side volume loss, accidental `DROP` | Railway dashboard → Postgres → Backups |
| Logical dumps, production (recurring schedule paused) | A bad migration, volume or database loss — **not** project deletion or account loss: the bucket is in the same Railway project | Production storage bucket (the API's `S3_BUCKET`), `s3://$BACKUP_S3_BUCKET/db-backup/postgres-weekly/`, encrypted with `age` |
| Historical development dumps | The former development database | Cloudflare R2 `linear-pad-db-backups-development/postgres/`, encrypted with `age` |
| Pre-deploy snapshot | The specific deploy you just shipped | `.local/db-snapshots/` on the machine that ran `make ship-prod` |

> [!WARNING]
> The recurring production dump is paused. Do not assume a recent one exists: check the date of the
> newest object in the bucket first, and take a dump before any risky change.

Logical dumps are taken by the `db-backup` Railway service in
[`linear-services/db-backup/`](../linear-services/db-backup/): a
`postgres:18-alpine` image with `age` and the AWS CLI whose `backup.sh` runs
`pg_dump -Fc | age | aws s3 cp`. The job publishes a `.dump.age` object after the pipeline
and staging size check succeed, prunes older backups to `BACKUP_KEEP_LAST` (default 7),
and pings `BACKUP_HEARTBEAT_URL` (or `…/fail`).
When `BACKUP_LEGACY_JOBS_DATABASE_URL` is set to the legacy Jobs logical database's
private URL, the same job also writes a separate encrypted dump under
`${BACKUP_PREFIX}-legacy-jobs/` with its own retention. Store the private URL on
`db-backup` and verify a restore into a separate logical database. The success
heartbeat covers both databases when the second URL is configured.
It is not an in-API worker because the API image has no `pg_dump` and a single
replica must not spend minutes dumping. Its variables are listed at the
top of [`backup.sh`](../linear-services/db-backup/backup.sh).
`npm run test:db-backup` exercises the script against fake tools.

After each published dump the job writes one row to the ERP's `backup_runs` table (kernel schema), so
the app knows its age. **Admin → ERP Platform Ops → Health** shows it, and the operator alert
`erp.backup_late` fires when it is older than `BACKUP_MAX_AGE_HOURS` (8 days by default, for a weekly
job). Until a job that has this step has run once, the page says the age is unknown and nothing is
paged. The row is written after the dump is safe: a failure to write it is logged and does not fail
the backup.

Railway runs one `production` environment. Preserve the latest verified
usable historical dump for each former development database in R2.

- The production job has no recurring schedule at present: it runs only when an operator starts it,
  with keep-last-1 retention under `BACKUP_PREFIX=db-backup/postgres-weekly`. Main Postgres PITR
  and recurring native snapshots are disabled. Redundant historical snapshots
  and dump objects may be pruned only after verifying a retained recovery point. Everything written
  since the newest dump has to be recovered by other means. The paused schedule was weekly,
  on Sunday at 03:17 UTC (`17 3 * * 0`), which left up to seven days uncovered. Jobs Postgres retains weekly native snapshots; Railway fixes weekly retention
  at 27 days and has no keep-last-1 schedule setting. Do not increase frequency
  merely to obtain a shorter TTL.
  If you turn a weekly schedule back on, configure the backup heartbeat monitor for a weekly interval plus run grace;
  setting the cron does not update the external monitor. Deploy the backup service
  with `../linear-private/linear-bits/scripts/ship.sh db-backup --env production`.
  It writes to the production media bucket under
  `BACKUP_PREFIX=db-backup/postgres-weekly`, beside, never inside, the `media/`
  prefix. Bucket, endpoint, access key and secret are references to the API's
  `S3_*` variables, so the secret lives in one place; the region is `auto`.
  `AWS_REQUEST_CHECKSUM_CALCULATION` and `AWS_RESPONSE_CHECKSUM_VALIDATION` are
  `when_required`, as in the API's client for Railway buckets. If the bucket's
  credentials are reset, copy the new pair from Railway's `bucketS3Credentials`
  into the API's `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` and redeploy both
  services: on 2026-11-02 a stale copy of that secret had left API media
  storage answering 502 and failed the first production backup with
  `SignatureDoesNotMatch`. Moving
  production to an off-platform bucket — which the "project deletion" row
  above needs — means pointing those variables at that bucket instead.

Keep the private `age` identities in operator custody, outside Railway and the
repository. The job always encrypts to `BACKUP_AGE_RECIPIENT`. It can also encrypt
the same archive to `BACKUP_AGE_RECOVERY_RECIPIENT` if configured. Either matching
identity can decrypt the resulting archive. Earlier archives still require one
of the identities they were originally encrypted to.

## Decide what you are recovering from

- **Bad migration, database otherwise healthy** → restore the pre-deploy snapshot
  or the most recent logical dump into a *new* database, verify, then cut over.
  Do not restore over the live database while the app is writing to it.
- **Database gone / project deleted** → provision new, restore latest dump, repoint.
- **Accidental delete of a few rows, recent** → Railway's own backup is faster;
  restore it to a scratch instance and copy the rows back by hand.

## Restore

### 1. Get the dump

`BACKUP_PREFIX` is `db-backup/postgres-weekly` for new production dumps.
The old production prefix is `db-backup/postgres`; historical development dumps
use `postgres`. Treat these as separate inventories during cleanup, verify the
newer backup belongs to the same database, and preserve unrelated bucket objects.
For old PITR repositories, use pgBackRest retention/expire with a dry run; never
delete individual WAL segments without dependency-aware expiration.

Use the full published filename, which includes a per-run suffix on new dumps.
Only select keys ending in `.dump.age`. Set `BACKUP_AGE_IDENTITY` locally to the
path of the private identity for a recipient of the selected archive.

```bash
aws s3 ls "s3://$BACKUP_S3_BUCKET/$BACKUP_PREFIX/" --endpoint-url "$BACKUP_S3_ENDPOINT" | awk '$4 ~ /\.dump\.age$/ { print $4 }' | tail
backup_dump='linear-pad-<stamp>-<run-id>.dump.age'
aws s3 cp "s3://$BACKUP_S3_BUCKET/$BACKUP_PREFIX/$backup_dump" . --endpoint-url "$BACKUP_S3_ENDPOINT"
age --decrypt --identity "$BACKUP_AGE_IDENTITY" -o restore.dump "$backup_dump"
```

A pre-deploy snapshot from `.local/db-snapshots/` is already plaintext `-Fc` —
skip the decrypt.

### 2. Provision a target

In Railway: **New → Database → Postgres**, in the same project and environment.
Copy its `DATABASE_URL`. Restore into a *new* instance every time — never over
the live one, so the broken state stays inspectable if the restore is wrong.

### 3. Restore

```bash
pg_restore --no-owner --no-acl --clean --if-exists \
  --dbname "$TARGET_DATABASE_URL" --jobs 4 restore.dump
```

Ignore `does not exist, skipping` notices from `--clean`. Anything else, stop
and read it.

### 4. Verify before cutting over

```bash
psql "$TARGET_DATABASE_URL" -c "select count(*) from public.profiles;"
psql "$TARGET_DATABASE_URL" -c "select count(*) from billing.grants;"
psql "$TARGET_DATABASE_URL" -c "select max(version) from public.schema_migrations;"
```

Row counts must be in the range you expect for the dump's timestamp, and the
migration version must match what the deployed backend expects. When a restore is
behind the running image, the API applies the missing migrations at boot, and in
production only if `MIGRATIONS_APPROVED_THROUGH` covers them (see
[production migration approval](DATABASE.md#production-migration-approval)). An image
older than the restored database does not become ready.

### 5. Cut over

A snapshot taken by the retired pre-unification migration tree is not cut over by pointing the
unified backend at it: the engine refuses that ledger. Restore it and follow the
[cutover runbook](DATABASE.md#cutover-runbook) instead.

`DATABASE_URL` is a Railway reference (`${{Postgres.DATABASE_URL}}`) on
`linearbits-app` — see `../linear-private/linear-bits/scripts/ship.sh`.
Point the service at the restored instance. Move `OWNER_DATABASE_URL`,
`RLS_BYPASS_DATABASE_URL` and `HOCUSPOCUS_DATABASE_URL` with it when they are set; otherwise
migrations, cross-tenant work or collaborative documents keep using the old database. A new
instance has none of the old one's roles, so create the ones those URLs name first. Redeploy, then
walk the [production checks](RELEASE_CHECKLIST.md#production). Sign in, load `/learn`, run one code
submission, and confirm a known Pro account still resolves as Pro.

### 6. Afterwards

Keep the broken instance until you are certain. Write down what happened, what
the data-loss window actually was, and whether the backup cadence was tight
enough.

## Quarterly drill

Restore the newest dump into a scratch Railway database, run the step-4
verification, record the wall-clock time it took, and delete the scratch
instance. If the drill fails, that is the finding — fix it before you need it
for real.

### Restore drill checklist

Work through it top to bottom; every box is evidence for the handoff.

- [ ] The Better Stack heartbeat for `db-backup` shows a ping within one
      schedule interval (a week plus run grace in production), and `aws s3 ls
      "s3://$BACKUP_S3_BUCKET/$BACKUP_PREFIX/" --endpoint-url
      "$BACKUP_S3_ENDPOINT" | tail -3` lists a dump from that interval. While the
      schedule is paused, record the age of the newest dump instead.
- [ ] The newest dump decrypts with the key from the password manager
      (`age --decrypt --identity … -o restore.dump …`); the file is `-Fc`
      (`pg_restore --list restore.dump | head`).
- [ ] `scripts/verify-pg18-snapshot.sh restore.dump` passes: it lists the
      archive and restores it into a scratch database with PostgreSQL 18
      client tools, so the dump is proven restorable, not just present.
- [ ] A scratch Railway Postgres receives `pg_restore` (step 3) and the step-4
      counts match the production figures of the dump's timestamp within the
      expected drift; `max(version)` equals the deployed backend's latest
      migration.
- [ ] One signed-in member's profile, progress and billing state read back
      correctly from the scratch instance.
- [ ] Wall-clock time from "get the dump" to "verified" is written down, with
      the date, in the release handoff; the scratch instance is deleted.
- [ ] If any box fails: the finding goes to the owner the same day, and
      `BACKUP_KEEP_LAST`, the cadence, or the runbook is changed before
      the next drill.

## Enabling the pre-deploy snapshot

`make ship-prod` (`../linear-private/linear-bits/scripts/ship.sh app --env production`) takes a snapshot before shipping `linearbits-app` to
**production** when this release changes `backend/db/migrations/` or `backend/db/seeds/`.
The gate skips the snapshot when comparison with the exact deployed SHA confirms
there are no migration or seed changes. The ship script can discover a current
successful deployment's immutable GHCR revision or clean source revision when
`DEPLOY_DATABASE_BASE_REF` is unset. It rechecks an inferred baseline before
shipping, and requests a restore point when the baseline cannot be proven.
For a retained, independently verified archive of this release, use the existing
receipt with the [CI-built image deploy command](DEPLOYMENT.md#ci-built-release-image)
to avoid taking a second snapshot.

With a logged-in Railway CLI and a registered SSH key, prefer a server-side
dump. The gate resolves the application owner's URL and checks that it belongs
to the same private Postgres service and logical database as the application
URL. The owner must be able to create and drop the scratch database used for
restore verification.

```bash
BACKUP_DATABASE_RAILWAY_SSH=1 \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

The SSH path streams a compressed PostgreSQL 18 archive from the server to
the protected local snapshot directory. If the stream fails, check SSH access,
the server's `pg_dump` version, the configured owner role and the selected
database before retrying. The database name can differ from the service default.
The server-side dump and the tunnel must agree on the database OID. Failed
archives are discarded and cannot authorize a migration.

A public connection runs `pg_dump` locally, so rows cross the network before
compression. Use the active TCP proxy host and port from the target
Postgres service and the database name from the live `linearbits-app` service's
`DATABASE_URL`. The service's default `DATABASE_PUBLIC_URL` can name a different
database. Use credentials for a role that can dump the live database and create,
restore, and drop a scratch database. Keep the assembled URL private.

```bash
BACKUP_DATABASE_URL='<production Postgres public proxy URL for the live app database>' \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

There is no way to ship schema without a restore point: the gate refuses
`SKIP_PRE_DEPLOY_SNAPSHOT`, which used to skip it.
