# Database backup

A container job that dumps PostgreSQL, encrypts the dump, and stores it in S3-compatible storage.

[How it works](#how-it-works) · [Configuration](#configuration) · [Run it](#run-it) ·
[Restore](#restore) · [Troubleshooting](#troubleshooting)

The dump is encrypted before it leaves the container, so the storage provider never holds readable data. The
container starts, runs one backup, and exits. It has no schedule of its own: run it by hand, or from a
scheduler that you set up.

## How it works

```mermaid
flowchart LR
  DB[("PostgreSQL")] -->|"pg_dump, custom format"| Age["age encryption"]
  Age -->|"upload"| Pending["Staging object"]
  Pending -->|"size check"| Final["Published archive"]
  Final --> Prune["Delete old archives"]
  Prune --> Ping["Heartbeat"]
```

The script streams the dump, so it needs no disk space for it. It uploads to a staging name first, and
publishes the archive only after a size check. Old archives are deleted only after a new one is published. A
failed dump or upload exits with a non-zero status and calls the failure heartbeat.

After the main database's archive is published, the script adds a row to the `backup_runs` table of that
database, so the app can show how old the newest backup is. If the row cannot be written, the backup still
counts.

Archives are named `<prefix>/<archive-prefix>-<time>-<run id>.dump.age` (default `linear-pad`).

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | required | Database to back up |
| `BACKUP_S3_BUCKET` | required | Bucket name |
| `BACKUP_S3_ENDPOINT` | required | Storage endpoint URL, starting with `https://` |
| `BACKUP_AGE_RECIPIENT` | required | [age](https://age-encryption.org) public key |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | required | Read and write access to the bucket |
| `BACKUP_AGE_RECOVERY_RECIPIENT` | none | Second public key that can also decrypt |
| `BACKUP_KEEP_LAST` | `7` | Number of archives to keep |
| `BACKUP_PREFIX` | `postgres` | Folder in the bucket |
| `BACKUP_ARCHIVE_PREFIX` | `linear-pad` | Filename prefix slug used for archives and retention pruning |
| `BACKUP_HEARTBEAT_URL` | none | Address to call after a success. A failure calls `<url>/fail` |
| `BACKUP_LEGACY_JOBS_DATABASE_URL` | none | A second, older Jobs database to back up |

Keep the age private key somewhere other than the server and the bucket. Without it, nobody can read the
archives.

## Run it

Create a key pair with `age-keygen`, then build and run the image from the repository root:

```bash
docker build -t linearbits-db-backup linear-services/db-backup
docker run --rm --env-file backup.env linearbits-db-backup
```

`backup.env` is your own file with the settings above. Do not commit it.

The image uses PostgreSQL 18 tools. `pg_dump` refuses to dump a server newer than itself, so change the base
image when you upgrade the server.

## Restore

Follow the [restore runbook](../../docs/RUNBOOK-DB-RESTORE.md). Test a restore into a separate database before
you rely on a backup.

## Testing

```bash
npm run test:db-backup
```

The tests run the script against fake tools. They need no database and no storage.

## Troubleshooting

| Message | Fix |
| --- | --- |
| `BACKUP_S3_BUCKET is required`, or another variable | Set the named variable |
| `BACKUP_KEEP_LAST must be a whole number, at least 1` | Use a positive whole number |
| `Invalid PostgreSQL backup URL or unsupported connection option` | Use a `postgres://` URL with a host and database name |
| `refusing to count that as a backup` | The upload was under 1,024 bytes. Check the `pg_dump` error above it |
| `heartbeat ping failed` | The backup itself continued. Check `BACKUP_HEARTBEAT_URL` |

## License

See the [license map](../../LICENSE-MAP.md).
