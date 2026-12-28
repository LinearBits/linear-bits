# Canvas collaboration relay

A [Hocuspocus](https://tiptap.dev/docs/hocuspocus) server that lets several people edit the same LinearBits
canvas and saves the result to PostgreSQL.

[Run it](#run-it) · [How it works](#how-it-works) · [Routes](#routes) ·
[Configuration](#configuration) · [Testing](#testing) · [Troubleshooting](#troubleshooting)

Browsers sync canvas documents through [Yjs](https://yjs.dev), which merges edits from several people
without conflicts. The relay checks who may join, passes updates between them, and stores the document. Party
games and interview room state use a different server, described in
[Realtime rooms](../../backend/README.md#realtime-rooms).

## Run it

You need Node.js 24.19.0. From the repository root, start Learn with the relay inside the API:

```bash
make dev-collab
```

To run only this service, with no sign-in and no saving:

```bash
make hocuspocus-service-install
cd linear-services/hocuspocus
HOCUSPOCUS_ALLOW_INSECURE=true npm run dev
```

```bash
curl http://127.0.0.1:1234/
```

The response is `ok`. `HOCUSPOCUS_ALLOW_INSECURE=true` lets any client read and write every document, so the
relay then listens on `127.0.0.1` only. Without `HOCUSPOCUS_AUTH_SECRET`, it refuses to start on a hosted
deployment.

## How it works

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Go API
  participant R as Relay
  participant P as PostgreSQL
  B->>A: Ask for a canvas token
  A-->>B: Signed, short-lived token
  B->>A: WebSocket /collab
  A->>R: Proxy the connection
  R->>R: Check the token and origin
  R->>A: Ask whether this person still has access
  R->>P: Load the document
  R-->>B: Sync document and edits
  R->>P: Save after edits pause
```

With `COLLAB_RELAY_EMBEDDED=true`, the Go API starts the relay as a child process, proxies `/collab` to it,
and restarts it if it stops. It can also run as a separate service.

- **Saving.** The relay waits up to 2 seconds after an edit, so a burst of edits becomes one write. It saves
  open documents before it shuts down. Documents are in the `yjs_documents` table.
- **Access.** The relay asks the API again every 60 seconds whether each person still has access. The API can
  also call `/revoke` to act immediately.
- **Limits.** The relay limits document size, message rate, and unauthenticated connections.

## Routes

| Path | Purpose |
| --- | --- |
| WebSocket on any path | Document sync |
| `GET /healthz` | 200 when documents can be saved, 503 when they cannot |
| `GET /` | 200 while the process runs |
| `POST /revoke` | Re-checks or ends access for a document. Requires the shared secret |

## Configuration

[`config.mjs`](config.mjs) is the only file that reads the environment, and it reports every problem at once.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOCUSPOCUS_AUTH_SECRET` | none | Signs tokens. It must match the API's value |
| `HOCUSPOCUS_ALLOW_INSECURE` | off | `true` allows a local relay with no secret |
| `DATABASE_URL` | none | Where documents are saved. Without it, documents stay in memory |
| `HOCUSPOCUS_ALLOWED_ORIGINS` | none | Browser origins that may connect, separated by commas |
| `HOCUSPOCUS_AUTHZ_URL` | none | API address for live access checks |
| `PORT`, `HOCUSPOCUS_PORT` | `1234` | Port. `PORT` wins when both are set |
| `HOCUSPOCUS_BIND` | `0.0.0.0` | Address. The default is `127.0.0.1` in insecure mode |
| `HOCUSPOCUS_MAX_DOCUMENT_BYTES` | 8 MiB | Largest document, from 64 KiB to 64 MiB |
| `HOCUSPOCUS_STORE_DEBOUNCE_MS` | `2000` | Wait before saving, from 500 to 2000 |
| `HOCUSPOCUS_AUTHZ_INTERVAL_MS` | `60000` | Time between access checks |
| `HOCUSPOCUS_PG_POOL_MAX` | `10` | PostgreSQL connections |
| `HOCUSPOCUS_TRUST_PROXY_HEADERS` | `false` (standalone) / `true` (embedded) | Trust the proxy-appended client IP header for rate and pre-auth connection limits |

Once you set `HOCUSPOCUS_ALLOWED_ORIGINS`, or run on a hosted platform, the relay treats itself as deployed.
It then also requires the allowed origins, `HOCUSPOCUS_AUTHZ_URL`, and `DATABASE_URL`. `RELAY_SETTINGS` in
`config.mjs` lists the remaining limits, and [Deployment](../../docs/DEPLOYMENT.md) covers production.

## Layout

| File | Contents |
| --- | --- |
| `server.mjs` | The server, its routes, and connection handling |
| `server-http.mjs` | HTTP helpers, Postgres pool options, and internal routes (`/healthz`, `/`, `/revoke`) |
| `server-authz.mjs` | Live authorization checks, revocation, and connection tracking |
| `server-hooks.mjs` | Hocuspocus lifecycle hooks (`onAuthenticate`, `onLoadDocument`, message filtering) |
| `logger.mjs` | Structured JSON/text relay logger |
| `config.mjs` | Settings and startup checks |
| `auth.mjs` | Token checks |
| `policy*.mjs` | Origins, rate limits, access checks, and document rules |
| `persistence*.mjs`, `store-scheduler.mjs` | Loading, saving, and save health |
| `shutdown.mjs`, `timeout.mjs` | Orderly shutdown and time limits |

## Testing

```bash
npm test --prefix linear-services/hocuspocus
```

`make test-services` runs these tests and the backup tests together.

## Troubleshooting

| Message | Fix |
| --- | --- |
| `HOCUSPOCUS_AUTH_SECRET is not set` | Set the same secret as the API, or `HOCUSPOCUS_ALLOW_INSECURE=true` for local work |
| `HOCUSPOCUS_ALLOWED_ORIGINS is required` | Add your site's origin, for example `https://learn.example.com` |
| `HOCUSPOCUS_AUTHZ_URL is required in production` | Point it at the API |
| `DATABASE_URL is required for durable collaboration` | Add a database, or remove `HOCUSPOCUS_ALLOWED_ORIGINS` for local work |
| `/healthz` returns `unhealthy` | The relay cannot save. Check the database connection |

## License

The relay uses the proprietary [Canvas license](LICENSE-CANVAS.md). See the [notice](NOTICE) and the
[license map](../../LICENSE-MAP.md#canvas).
