# LinearBits services

The processes that run beside the LinearBits app: canvas collaboration, code execution, database backups,
and Cloudflare Workers.

The [web app](../web/README.md) and the [Go API](../backend/README.md) have their own folders, and the Python
services are in [`ml/`](../ml/README.md).

## Services

| Folder | Purpose | Needed for local work? |
| --- | --- | --- |
| [`hocuspocus/`](hocuspocus/README.md) | Live canvas editing over Yjs | Only for multiplayer canvas |
| [`piston/`](piston/README.md) | Runs learner code in a sandbox | Only to run code on a server |
| [`db-backup/`](db-backup/README.md) | Encrypted PostgreSQL backups | No |
| [`workers/`](workers/README.md) | Catalog art delivery and the `www` redirect | No |

`lib/` holds helpers for the Workers, and `scripts/` holds the checks that every Worker must pass.

## How they connect

```mermaid
flowchart LR
  Browser --> Web["Web server"]
  Web -->|"/api, /ws, /collab"| API["Go API"]
  API -->|"starts and proxies"| Relay["Hocuspocus relay"]
  Relay --> DB[("PostgreSQL")]
  API --> DB
  Web -->|"run code"| Piston
  Web -->|"/catalog, CATALOG_UPSTREAM"| Static["catalog-static Worker"]
  Backup["db-backup"] -->|"pg_dump"| DB
  Backup -->|"encrypted archive"| S3[("S3-compatible storage")]
```

## Commands

From the repository root:

| Command | Purpose |
| --- | --- |
| `make dev-collab` | Start Learn with the relay inside the API |
| `make test-services` | Test the relay and the backup script |
| `make test-edge-workers` | Test the Workers and check their layout and routes |

The runtime versions that Piston installs are pinned in
[`runtime-versions.env`](piston/runtime-versions.env). Production settings for each service are in
[Deployment](../docs/DEPLOYMENT.md).

## License

Terms differ by folder. The relay uses the proprietary [Canvas license](../LICENSE-CANVAS.md), and the
Workers use AGPL-3.0-or-later. The [license map](../LICENSE-MAP.md) is authoritative.
