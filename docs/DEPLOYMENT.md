# Deployment

## Self-hosted production

Build Learn with `VITE_BUILD_ID` set to the reviewed source revision and
`VITE_PUBLIC_APP_URL` set to the public HTTPS origin. The build uses that
origin for canonical links, the sitemap, robots, and the crawler shells.
Set `VITE_API_SERVER_URL=/` when Learn proxies browser API requests itself.
Point `PAD_API_UPSTREAM` at the private Pad API address and set
`CATALOG_UPSTREAM` to the catalog server for the fork. With no upstream
configured, the hub serves bundled catalog files and returns 404 for missing art.
Use the same `VITE_PUBLIC_APP_URL` at runtime. When running the server outside
the container, also set `VITE_BUILD_ID` to the revision used for the build so
`/readyz` reports that revision.
Use separate upstream origins for the API and catalog. The server rejects an upstream
that points back to the configured Learn host or its `www` alias.
Set `BIND_ADDRESS=127.0.0.1` on Learn when a reverse proxy on the same host terminates TLS.

For a single cohesive container image (Learn SPA, Go Pad API, embedded ERP, and embedded Hocuspocus under one `$PORT` process supervised by `productionServer.mjs` with `SINGLE_UNIT=true`), build from the repository root [Dockerfile](../Dockerfile) or run the self-contained stack in [docker-compose.yml](../docker-compose.yml) (see [One machine with Docker](#one-machine-with-docker)). External Piston judging (`--profile piston` / `CODE_RUNNER_URL`) and the deterministic Python utilities (`LINEAR_ML_PAD_BASE_URL`) remain optional.

### One machine with Docker

[`scripts/self-host/self-host.sh`](../scripts/self-host/self-host.sh) writes the settings, builds
the image and starts the Compose stack. The image needs source from six sibling repositories
(`linear-erp`, `linear-job`, `linear-memory-language`, `linear-browser-extension`,
`linear-courses` and `linear-encyclopedia`), so clone them beside this one first. Check each out
at its commit in [`.github/workspace-revisions.json`](../.github/workspace-revisions.json) to
build the combination that CI tests. Then run:

```bash
scripts/self-host/self-host.sh init owner@example.com   # writes ~/linearbits/.env once
scripts/self-host/self-host.sh up                       # builds, starts, waits for an answer
```

`init` generates every key listed below, sets `CODE_RUNNER_DISABLED=true`, and never overwrites
an existing file. `up` stages the sibling sources into the Git-ignored `.release-deps/`, builds
the image and prints `LinearBits answers at http://localhost:8080`. Sign in with the owner email.
The first password is `PLATFORM_ADMIN_PASSWORD` in the settings file; change it after you sign in.
`SELF_HOST_DIR` moves the settings and backups, and `APP_PORT` changes the port when you run `init`.
The script also has `status`, `backup`, `verify`, `restore` and `reset-password` commands. The
install backs itself up every night and checks each copy; see
[Choose where backups go](SHOP-INSTALL.md#choose-where-backups-go).

To update, run `backup` first, because a new version can change the database when it starts. Then
delete the staged copy and run `up` again:

```bash
scripts/self-host/self-host.sh backup
rm -rf .release-deps      # from the root of this checkout; it holds only copied sources
scripts/self-host/self-host.sh up
```

Without that deletion, `up` stops with `Release dependencies already staged; use a fresh context`
and leaves the running stack as it was.

To run Compose directly, stage the siblings, put the required variables in `.env`, then build:

```bash
node scripts/stage-release-dependencies.mjs --target all --dest .
docker compose up -d --build
```

The app listens on `127.0.0.1:8080` (`APP_BIND`, `APP_PORT`) and PostgreSQL on
`127.0.0.1:5432` (`POSTGRES_BIND`, `POSTGRES_PORT`). The settings that `init` writes use port
`55432` for PostgreSQL instead. See [Install the till in one
shop](SHOP-INSTALL.md) for a full walkthrough of a single-computer ERP install.

### Required production settings

In production the single-unit supervisor refuses to start, before it launches
any child process, until every persistent secret is set. It names the missing
variables and never prints a value. Production means `APP_ENV`, `GO_ENV` or
`ENVIRONMENT` is `production`, the container runs on Railway, or `NODE_ENV` is
`production` while `APP_ENV` is unset. The required variables are:

- `EDGE_PROXY_SECRET`, `RUNNER_SESSION_SECRET` and `HOCUSPOCUS_AUTH_SECRET`
- `SECRETS_ENCRYPTION_KEY`, `CREDENTIAL_SIGNING_KEY` and `APP_ENCRYPTION_KEY`
- `JWT_SECRET`, plus a matching `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`
- both run attestation pairs: `RUN_CHALLENGE_SIGNING_KEY`,
  `RUN_CHALLENGE_SIGNING_KID`, `RUN_CHALLENGE_VERIFY_KEYS`,
  `RUN_RESULT_SIGNING_KEY`, `RUN_RESULT_SIGNING_KID` and
  `RUN_RESULT_VERIFY_KEYS` (not needed while `CODE_RUNNER_DISABLED=true`)

A value generated at boot would change on every restart: encrypted rows would
stop decrypting and every session would end. `METRICS_BEARER_TOKEN` stays
optional, because without it the operator endpoints answer only loopback
callers. The image defaults `TRUST_PROXY_HEADERS` to `false` in production, but
`docker-compose.yml` passes `true` unless you set it. Keep `true` only behind a
proxy you control, and otherwise put `TRUST_PROXY_HEADERS=false` in `.env`, or
callers can choose the address that rate limits see (see
[Client addresses and rate limits](#client-addresses-and-rate-limits)).
`self-host.sh init` writes `false` for you. Every
other run, such as `APP_ENV=development` or `preview` off Railway, still
generates ephemeral values and trusts proxy headers. Compose sets `APP_ENV=production`, so
put these variables in its `.env` file. Generate the single values with
`openssl rand -base64 32` (`openssl rand -hex 32` for `APP_ENCRYPTION_KEY`),
the JWT pair with `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048`
and its public half, and the run attestation pairs as described in
[runner keys for a fresh deployment](code-run.md#runner-keys-for-a-fresh-deployment).

To enforce a migration approval limit in Compose, set
`MIGRATIONS_APPROVED_THROUGH` to the latest reviewed migration. Take a restore
point before migrating a database that contains data. See
[production migration approval](DATABASE.md#production-migration-approval).

Run the API in `APP_ENV=production` with `BUILD_SHA` set to its source
revision. Supply database and migration settings, your public app origin,
trusted proxy settings, and deployment-generated keys as described in the
[backend environment example](../backend/.env.example). The API reads its
environment once, through
[`internal/platform/config`](../backend/internal/platform/config/config.go),
and in production refuses to start before it opens the database, listing every
problem at once: `DATABASE_URL`, `RLS_BYPASS_DATABASE_URL`, a valid
`ALLOWED_ORIGINS` entry, `TRUST_PROXY_HEADERS=true`
(unless `SINGLE_UNIT`), `SECRETS_ENCRYPTION_KEY`, `CREDENTIAL_SIGNING_KEY`,
`HOCUSPOCUS_AUTH_SECRET`, both run attestation pairs (unless
`CODE_RUNNER_DISABLED=true`), `SENTRY_DSN` when Sentry is required, and no
`SEED_TEST_USER_PASSWORD`. Outside Railway the
API can use its first-party error collector without a Sentry account. Set
`SENTRY_REQUIRED=false` to use that setup in a self-managed Railway project.
On a fresh fork database, set `PLATFORM_ADMIN_DOMAIN` to your staff email
domain and `PLATFORM_ADMIN_EMAIL` to the exact owner address on that domain.
Use the same values when applying migrations and running the API. Changing
these settings on an established database requires a separate owner transfer.

Metrics are off the public port. Set `OPS_ADDR` (for example `127.0.0.1:9090`, or `[::]:9090` on a private
network) to start a second listener that serves only `/metrics` in the Prometheus text format: per-route
`http_requests_total` and `http_request_duration_seconds`, `egress_requests_total` and
`egress_request_duration_seconds` for outbound calls built with `shared/egress`, and `db_queries_total`
and `db_query_duration_seconds` for Postgres queries executed through pgx pools. Any address that is not a
loopback address needs `OPS_METRICS_TOKEN`, which the scraper sends as `Authorization: Bearer <token>`; the
API refuses to boot otherwise. Do not publish the ops port through a public domain.

Set the controls for the parts you operate using their owning configuration.

| Area | Configuration |
| --- | --- |
| Web identity and links | Set `VITE_PUBLIC_OPERATOR` and `VITE_SOURCE_CODE_URL` in the [Learn build environment](../web/.env.example). Operator settings cover the product name, tagline and description, logo, app and share images, About page, status links, and security contact. The same settings feed the HTML, crawler previews, footer, and installed web app. |
| Curriculum, plans, policy and help | Edit the catalog and publish policy and help for your instance through [Pages & Docs and Content Studio](ADMIN-CONSOLE.md). Configure plan rules, limits, feature availability, and announcements through the [admin console](ADMIN-CONSOLE.md) and [feature flags](FEATURE-FLAGS.md). Fork builds load About, help, and policy content in the app. The database starts with the included curriculum and reference copy. |
| Database and collaboration | Supply your own `DATABASE_URL`, migration approval, allowed origins, embedded relay settings and relay secret in the [API environment](../backend/.env.example). See [database operations](DATABASE.md) and [embedded collaboration](#collab-on-the-pad-api). |
| Authentication, scheduling, billing, and email | Set provider credentials and allowed callback origins in the [API environment](../backend/.env.example). Use `MAIL_OPERATOR_NAME` and `MAIL_SUPPORT_EMAIL` for the service mail footer. Set `CAREERS_MAIL_DOMAIN` to enable candidate addresses on your domain and `APPLY_MAIL_DOMAIN` for earlier aliases still receiving mail. |
| Analytics and error reporting | Set `VITE_GTM_CONTAINER_ID` and the matching provider settings in Admin → Analytics → Integrations if using Google. Set `VITE_GOOGLE_SITE_VERIFICATION` for site ownership verification. Configure PostHog and error reporting in the Learn build environment. `VITE_DISABLE_EXTERNAL_ANALYTICS=1` disables GTM and PostHog. The reference Google identifiers apply only to the LinearBits public origin. |
| Code execution | Configure the [sandbox and signing keys](code-run.md#runner-keys-for-a-fresh-deployment). Set `CODE_RUNNER_DISABLED=true` on both Learn and the API for a deployment without remote judging. Readiness still requires the web shell and a configured API upstream. |
| Mobile and extensions | Set the [native API, public web origin, and app identity](DEVELOPMENT.md#native-ios-and-android-app) and the [extension build origins](BUILD.md#browser-extensions). |
| Jobs automation and Python | Configure the optional [AI Apply worker](#self-hosted-ai-apply-worker) for your own account and the [Python gateway](../ml/README.md) for resume parsing and other utilities. |
| Edge and backups | Configure the Worker routes, upstreams, and storage bindings in each service's [Wrangler configuration](#catalog-edge-delivery). Set backup destinations, credentials, and retention in the [backup service](RUNBOOK-DB-RESTORE.md). |

Public problem previews use the instance's same-origin `/catalog/` route for artwork.
To enable daily platform reports on a fork, sign in as the instance owner and
save the recipients and schedule in the admin console.
Set browser store listing URLs in Admin → Jobs → Settings. A blank URL
hides that store.

Redirect Workers take their destinations from their own Wrangler settings.

Set `FREE_PRACTICE_ALLOW_CUSTOM_POLICY=true` on the API if you manage your own
free-practice plan in the admin console. Readiness still checks database and
seed integrity. The reference release check requires the shipped plan.

Verify both readiness endpoints and the seeded catalog through the Learn origin
before exposing the instance.

## Reference Railway Deployment (Maintainers)

> **Self-hosted users:** You do not need the maintainer overlay below. Build and run the root `Dockerfile` directly using the self-hosted configuration above.

The LinearBits maintainers deploy to a single Railway `production` environment using an optional private overlay checkout (configured via `LINEARBITS_PRIVATE_ROOT`, defaulting to a sibling `../linear-private` checkout) containing the Railway IaC (`linearbits-app`, `linearbits-ml`, `db-backup`, and optional `ai-apply-worker` disabled by default) and its deploy script.

For the production app, use the hosted release image. Railway pulls its verified
GHCR digest, so the app source archive never crosses the upload proxy.

```bash
make build-release-image    # build or reuse the image for the reviewed main commit
make ship-image             # once the hosted image is ready
```

`make ship` runs a small preflight (typecheck plus the tests Vitest associates
with what changed), stages the build context, uploads it, and blocks until the
deployment reaches `SUCCESS`. `make check` is **not** on the deploy path; run it
by hand before a normal production release.

## Branch release flow

`main` is the production release branch. Changes reach it from topic branches
through reviewed pull requests, as described in [Contributing](../CONTRIBUTING.md#review-and-merge).
Run integration and entitlement QA on an isolated local stack before merging, then
ship the reviewed `main` revision to Railway `production`. See the
[release checklist](RELEASE_CHECKLIST.md#local-release-qa).

Every companion repository in the `linearbits` workspace follows the same branch
roles. Production deployments and package releases use revisions on `main`. Companion libraries and course packs ship through
the platform's pinned dependencies unless they have their own release workflow.

1. Commit and push the reviewed core and companion repositories, then sync pinned dependencies (`npm run workspace:sync`).
2. Merge the reviewed revision into `main` and run `make check` on that exact
   source graph. For an urgent hotfix, record the focused checks and any omitted gate.
3. Run `make build-release-image`, then `make ship-image` once the reviewed app image is available.
   Its root image contains the web supervisor, Go API, ERP and embedded collaboration relay.
   For an approved ML release, use `make build-release-image RELEASE_TARGET=ml` and `make ship-ml-image`.
   Verify Railway `SUCCESS`, `/readyz`, authenticated persistence and the changed production path.

Both upload scripts require HEAD at the production branch tip pushed to `origin`.
A clean detached worktree at that commit is valid. Set `RAILWAY_PRODUCTION_BRANCH`
if your repository uses a different production branch name.
To redeploy an older commit, name it with `--from-commit`, which accepts any commit reachable
from that pushed tip. Add `--allow-branch-mismatch` only when the commit is not on the
production branch. See [Rollback](#rollback).
Railway has no automatic deployment triggers for these services: pushing a branch alone
does not deploy it. The scripts pass the project, environment, and service on
every Railway command, independent of the current CLI link.
Export `RAILWAY_DEPLOY_PROJECT_ID` with the intended project UUID before running
an upload command. `railway status --json` reports the linked project ID. Set
`RAILWAY_APP_SERVICE`, `RAILWAY_ML_SERVICE`, `RAILWAY_WORKER_SERVICE`,
or `RAILWAY_DATABASE_SERVICE` when your project uses different service names.
The maintainer Railway IaC lives in `../linear-private/linear-bits/.railway/`.

Other single services:

```bash
make ship-prod
make ship-ml
make ship-worker                                                 # optional; keep disabled unless explicitly enabled
```

Production app releases run the restore-point and migration approval gates
when migrations or canonical seeds change. When the current successful deployment
identifies an unambiguous source commit, the database gate can infer its baseline
and avoid a redundant snapshot for unchanged migrations and seeds. See
[Production database gate](#production-database-gate).
The app preflight runs the changed Go packages and collab relay tests;
`--full-check` runs all backend module tests.
When Railway records a successful deployment's source SHA, affected tests span
every commit since that deployment. For immutable GHCR deployments, the ship script
reads the revision from the deployed image manifest. Older deployments without a source SHA fall
back to the newest commit; run `make check` for a normal production release.

Hosted app releases also require the sibling `linear-erp` and `linear-job` checkouts;
`extensions/study-journal/backend` builds directly from this repository's `go.work`. Commit and push
`linear-bits`, `linear-erp`, and `linear-job` before shipping. `scripts/stage-release-dependencies.mjs` copies only Git
source inputs into the upload, records every file hash and repository revision, and
rejects dirty or unpushed dependencies during shipping. Shipping also passes `--require-pinned`: a
sibling checkout must sit at its pin in `.github/workspace-revisions.json`, the revision CI tested, so
a sibling that moved past its pin needs a new pin commit before it ships. The same file pins
`linear-private`: `ship.sh` refuses deploy tooling that is not at that pin or has uncommitted
changes. Archived app contexts must
include this staged private source; a raw core-only GitHub build is not a hosted ERP
release. The backend image explicitly enables the `erp_embedded` build tag.

For `--archive` or `--from-commit`, the upload uses the sibling commits in
the selected Pad revision's `.github/workspace-revisions.json`. Every pinned commit
must be available locally and reachable from a published branch. For a historical Pad
revision, run the command from an up-to-date checkout of this repository, with
`linear-private` at the commit that revision pins.

Useful flags: `--no-check` (skip the preflight, for a rollback), `--full-check`
(run the app's whole unit suite), `--no-wait` (upload and return),
`--allow-dirty` (see below).

A production ship refuses, before any preflight, snapshot or upload, when a file
it would upload has uncommitted or untracked changes: `railway up` ships the
working tree, so another session's work in progress would go live with it.
The check mirrors what each target stages (`UPLOAD_PATHS` in the private deploy script), so test
files, scratch folders, `backend/regression` and the excluded app trees
(`excludedAppTrees` in `scripts/lib/app-context.json`) do not count. Gitignored files
are invisible to it, so keep local artifacts out of the staged source paths;
`public/downloads` is excluded because the image generates its download ZIP.
Commit first, or ship from a clean worktree of the commit; `--allow-dirty`
overrides the refusal on purpose. The release id carries `-dirty` only when an
uploaded file is dirty. When Railway
rejects an upload the script prints Railway's reason, and when a deployment
fails it prints the tail of that deployment's build and deploy logs.

### CI-built release image

The hosted deployment builds the app or ML gateway in a remote Linux builder and
publishes the image to the existing private `ghcr.io/linearbits/linear-bits`
package. App tags use the full release SHA. ML tags use `ml-<full SHA>`, with a
separate build cache so either service can be built independently. The same
package gives both targets the repository's existing Actions access.

From a clean checkout at the pushed production commit, request the artifact
while running the local release checks and preparing the database restore point:

```bash
make build-release-image                    # app
make build-release-image RELEASE_TARGET=ml  # ML only
make build-release-image RELEASE_TARGET=both
```

The command verifies the private package and pinned release tooling, reads only
Dockerfile-declared public build arguments from the scoped Railway app, and
synchronizes `RELEASE_PUBLIC_BUILD_ARGS` when an app build needs new values.
It reuses a published Linux/amd64 digest when its source, commit, target, production
environment, judge setting and public build configuration match. With `RELEASE_TARGET=both`,
it requests only the missing targets. A missing image, older image without the build labels,
or unreadable registry starts a hosted build. To request a fresh build for the same inputs,
run `RELEASE_IMAGE_REBUILD=1 make build-release-image` or select **force_rebuild** in Actions.
The workflow resolves the requested ref once and serializes overlapping builds for each
target and commit.
A configuration change while the build is queued aborts that build before it
can produce an incorrectly configured image. The workflow builds artifacts and
does not deploy or replace the local release checks.

Once the image tag exists, deploy its verified immutable digest:

```bash
make ship-image
make ship-ml-image                          # only when the ML update is approved
```

By default, these commands resolve and verify the image manifest, Linux/amd64
platform, revision, service target, and public build configuration before
preflight and the database gate. They recheck the immutable digest and Railway
configuration before changing the source. A normal ship needs only the registry
metadata. When a database change needs migration approval and the pinned sibling
history is unavailable locally, the deploy client reads migration filenames from
a stopped container created from that verified digest. Docker can pull the image
for this check. Set `LINEARBITS_PREBUILT_MANIFEST_ONLY=0` for a full local pull
and baked release-id check. The hosted app builder stages
all pinned source dependencies. The deploy client needs the clean app checkout
and pinned private tooling but does not restage the hosted build context.

For an already verified isolated PostgreSQL 18 restore of this exact release and
production baseline, use the existing receipt through the same deploy entry
point. The receipt is fully verified before the deploy and checked again against
live production before changing the image source:

```bash
make ship-image SHIP_ARGS="--from-commit $(git rev-parse HEAD) --verified-isolated-local-restore /absolute/private/expectation.json"
```

`--verified-local-restore` and `--verified-restore-receipt` also work for their
respective evidence formats. When the complete release preflight for the exact
commit already passed, add `--no-check` to `SHIP_ARGS`. This does not skip the
database gate or the image verification.

One-time hosted setup:

- Give `LinearBits/linear-bits` **Write** under Manage Actions access in the
  [private GHCR package settings](https://github.com/orgs/LinearBits/packages/container/linear-bits/settings).
  Keep the package private. The app and ML tags and caches use this same access. The
  workflow tests upload authorization before building with an empty registry
  upload session. It attempts to cancel the session immediately; the registry
  expires it if cancellation is unavailable.
- Configure `PRIVATE_SOURCE_READ_KEY` as a read-only deploy key for `linear-private`.
  Configure the workspace source keys required for private sibling repositories.
- Configure Railway private GHCR pull credentials for each service that will
  consume registry images. The hosted builder does not require Railway credentials.
- Run `make build-release-image` to synchronize the public configuration and
  request a build. For a manual workflow dispatch, set `RELEASE_PUBLIC_BUILD_ARGS`
  to the app's current public values first.

`make ship-prod` and `make ship-ml` remain available for deliberate source uploads.

Both paths must supply the private hidden judge corpus. Staging copies
`linear-private/linear-bits/judge/hidden-cases.json` to
`.release-private/judge/hidden-cases.json` in the build context and passes the
build argument `LINEARBITS_REQUIRE_JUDGE_HIDDEN=true`, so a build without it
fails instead of shipping a judge that refuses every Submit. The image then
contains the hidden judge bundle: keep `ghcr.io/linearbits/linear-bits`
private. Self-hosted builds without the corpus serve Run normally and report
trusted Submit unavailable (see [code-run.md](code-run.md#trusted-judge-the-hidden-suite)).

### Private registry fallback

When Railway rejects a large source upload, the app can build the same staged
context locally and deploy it from private GHCR:

```bash
../linear-private/linear-bits/scripts/ship.sh app --env production \
  --registry-image "ghcr.io/linearbits/linear-bits:$(git rev-parse HEAD)"
```

Use a clean checkout at the pushed production branch tip. This mode retains the
normal preflight, pushed dependency and database restore-point gates, and rejects
`--allow-dirty` and `--allow-branch-mismatch`. Docker with Buildx must be running
and authenticated to push the private package; configure Railway's private-registry
pull credentials separately. The script never reads or changes those credentials.
Keep the repository image private, since the hosted build contains private source.

The image is built for `linux/amd64` from the root Dockerfile with `--load`.
Only declared `VITE_*` arguments and `CAPTURE_TRUSTED_ORIGINS` are copied from
Railway's public build configuration; runtime credentials are excluded. Build
identity arguments use the full source SHA. Before pushing, the script verifies
the OCI revision label and the baked `/app/release-id`, then connects Railway to
the pushed immutable digest. It deploys from that source and waits for exactly one
new deployment whose image reference matches the digest, never merely the latest
deployment. An ambiguous or missing match fails closed and requires inspection
before retrying, because the provider may already have started a deployment.

The script resolves the target service and environment IDs within the explicit
project, then records that service's source references across all environments.
It refuses an existing repository source and any concurrent source change during
the build. After the image is verified, `environmentPatchCommit` updates only the
target environment's image reference with `skipDeploys: true`; readback must prove
the target digest and preserve any other source references before a deployment is
requested.

Record the previous target source and successful deployment before shipping.
The image source persists: restore its prior image reference (JSON `null` for a
local-upload source) using an environment-scoped `environmentPatchCommit` with
`skipDeploys: true` and only the intended service's `source.image` field, then
follow the normal validated release/rollback flow. Do not use service-wide
`source connect` or `source disconnect` for this recovery; changing configuration
alone is not a rollback.

## Which services deploy how

The `linearbits` Railway project runs a single `production` environment. The deployment targets are:

| Service | Source and deployment | Operational ownership |
| --- | --- | --- |
| `linearbits-app` | Root `Dockerfile`; `make ship-prod` | Web, Go API, ERP and embedded Hocuspocus in one supervised container; one replica |
| `linearbits-ml` | `ml/`; `make ship-ml` | Python gateway for Pad utilities and resume parsing (`LINEAR_ML_GATEWAY_SERVICES=pad,resume`) |
| `ai-apply-worker` | `../linear-job/browser/services/ai-apply-worker/` at the pinned `linear-job` revision; `make ship-worker` | Optional; disabled in `../linear-private/linear-bits/.railway/railway.ts` unless explicitly enabled |
| `db-backup` | `linear-services/db-backup/`; `../linear-private/linear-bits/scripts/ship.sh db-backup --env production` | Encrypted backups and retention; see the [restore runbook](RUNBOOK-DB-RESTORE.md). The recurring production schedule is paused. |
| `Postgres` | Existing Railway database service | Owner credentials reserved for migrations, seeds and backup operations |

When converting an existing installation, preserve the learning-hub service ID and domains while
renaming it to `linearbits-app`. Retain old standalone backend and relay resources for rollback,
stop their writers at cutover, and preserve required host compatibility through reviewed routing.
Do not run the old relay beside the embedded relay. Existing media, animation and separately owned
services are not automatically deleted or redeployed by this topology change.

The root app context and private companion revisions are staged by the release scripts; raw
repository-triggered builds do not include the private dependency payload. Python gateway routing is documented in [the gateway deploy instructions](../ml/docs/deploy.md).

The production app is released through staged CLI uploads. Repository sources are omitted from
its current IaC configuration, so pushing a branch does not deploy it. `productionServer.mjs`
also refuses a Git-triggered production start when `RAILWAY_GIT_BRANCH` is set; retain this
protection when reconciling existing service settings.

The production API also has a server-side migration approval check; see
[Production database gate](#production-database-gate).

Media storage routes (`/v1/objects/*`, `/v1/files/*`, `/v1/plugins/*`, `/uploads/public/*`)
mount on the Pad API when `LINEAR_ASSET_SERVICE_TOKEN` and `SIGNING_SECRET` are set.
They stay outside the learner session. When `STORAGE_PROVIDER=s3` (or complete `S3_*` Railway
Bucket settings) is configured, the same durable store keeps Jobs résumé originals under
`private/resumes/` (`identity.user_files`), applicant photos (`private/applicant-photos/`),
employer submission résumés (`private/employer-submissions/`), AI Apply captures, Scene Book
uploads (`private/scene-images/`), feedback screenshots (`private/feedback-screenshots/`),
private error source maps (`private/error-source-maps/`), and cold Study Canvas version
snapshots (`private/problem-canvas-versions/`) out of PostgreSQL (see
[Shared object storage](DATABASE.md#shared-object-storage-railway-bucket--s3)). Without durable
S3 storage those payloads fall back to local disk or legacy database columns. Animation packages
ship inside the Learn bundle. The separate media service and the `linear-pad-animations-*`
services are not upload targets.

Course packs, such as Mathematics, live in the sibling [`linear-courses`](https://github.com/LinearBits/linear-courses) repository (`../linear-courses/courses/*`).
The app build stages those sibling checkouts into `/linear-courses` and `/linear-encyclopedia`, and the API image applies the
committed `backend/packs/catalog.json` through `PAD_EXTENSION_CATALOG`.
A pack release reaches learners when the app image deploys. See
[Ship a first-party course pack](EXTENDING.md#ship-a-first-party-course-pack).

`linearbits-app` builds from the repository root `Dockerfile`. The embedded API's `/readyz`
`release.buildSha` is the deployment's `RAILWAY_GIT_COMMIT_SHA` for a push; the
`BUILD_SHA` service variable the recovery script stamps is only the fallback
for CLI uploads, because it outlives the deploy that set it.
A public caller (Railway's health check, monitors, the hub's `/api/readyz`)
gets only `{"status","ok"}` under the same 200/503; the release, migration,
seed and free-practice detail goes to a loopback caller with no proxy headers
(local runs, a shell in the container) or to a signed-in admin's session
cookie. The release gate (`scripts/release/backend-release-readiness.mjs`) sends that
cookie from `LINEAR_PAD_ADMIN_SESSION`; never print or commit its value.
Because the public answer carries no reason, the API logs one
`readyz: not ready` line with a `reason` each time the verdict changes — for
example a database migrated past the image ("unknown to this image: …"), which
is what an older tree or Railway's Rollback button hits. Read it with
`railway logs --deployment <id>` when a deploy fails its health check.
The staged app context excludes regression fixtures and local runtime state; the root image
copies the committed `linear-services/hocuspocus/` runtime into its relay dependency stage.

Active repository services deploy through the scripts above. The legacy Memory source has moved outside this repository, so its existing Railway
service must not be used as evidence of a new build from this checkout.
Pad API checks run locally with `make pad-api-check`. They do not gate Railway,
so the only remote clock is Railway's own build. Measure the preflight, upload,
and Railway wait before changing the release path.

### Keep archived Jobs privacy available

The standalone Jobs API can retire once the primary app is serving Jobs and has
direct access to the separate archive. Set `LEGACY_JOBS_PRIVACY_DATABASE_URL`
on the primary app before deploying the retirement release. Use the existing
private archive database and its fenced Jobs role. Keep the archive and its
encrypted backup configured through the cutover.

Verify account export and erasure against an isolated fixture before promotion.
After deployment, confirm primary readiness and native Jobs routes before
stopping the standalone API. Then remove `JOBS_API_BASE_URL` and
`JOBS_SERVICE_TOKEN` from the primary app. The app rejects a missing archive DSN
while either old setting is present. Installations without a Jobs archive leave
all three settings unset. A rollback to a release that still uses the legacy
HTTP privacy API requires restoring the standalone service and both of its
settings before rolling the primary app back.

### Historical split-service migration

Games and Company now ship inside Learn as its own routes (`/games`, `/company`;
the old `/erp/games` and `/erp/company` links redirect), and the Resume frontend as
a Linear Jobs screen (`/jobs/resume-parser`; `/erp/resume-parser` redirects). None needs a service of its own. Their former repositories are in `../../archived/`. Native Jobs uses the
primary database. The legacy Jobs API and its database have separate ownership.
Piston uses privileged containers on Linode. Its deploy target is
`make piston-linode-deploy`.

All unified web, API, ERP, Hocuspocus, and Jobs workloads run inside
`linearbits-app` against the single primary `Postgres` database and `production`
domains; retired separate service scripts (`platform-railway-migrate.py`,
`railway-deploy.sh`, `ship-ml.sh`) have been removed.

### How the hub stopped being CLI-only

Earlier hub releases used repository build sources. The unified app now requires staged CLI
uploads so the reviewed private companion repositories and source manifest travel together;
its IaC leaves repository sources omitted. Preserve production branch checks and validate the
actual service configuration before changing an existing source attachment.

The Learn image installs the committed workspaces and public npm packages.
Builds can run with a clean npm configuration and no registry credentials.

`VITE_STRIPE_PUBLISHABLE_KEY` and `VITE_POSTHOG_PROJECT_TOKEN` are public
client identifiers (a Stripe `pk_` key and a PostHog project token). They stay
`ARG` plus `ENV` so Vite inlines them and a changed value rebuilds the bundle.
Docker's secret heuristic matches those names; each of these instructions
skips `SecretsUsedInArgOrEnv`.

The embedded relay dependency stage uses its own public lockfile and needs no registry credential.

## Collab on the Pad API

The unified app sets `COLLAB_RELAY_EMBEDDED=true` and `VITE_HOCUSPOCUS_URL=/collab`.
The Go API supervises Hocuspocus on loopback, and the web ingress exposes it at
`wss://<app-origin>/collab`. Keep one app replica because the relay owns one in-memory copy
of each document. Drain and stop the old standalone relay before enabling this writer.
The ERP itself can run in several processes on one database: see "Several servers on one
database" in the ERP's `docs/CONFIGURATION.md`. A second replica needs the relay moved out first.

Set `HOCUSPOCUS_DATABASE_URL` to a dedicated role with DML only on `collab.yjs_documents`;
`DATABASE_URL` remains the API role and `OWNER_DATABASE_URL` never reaches the relay child.
For PostgreSQL endpoints using libpq's encrypted, unverified `sslmode=require` semantics,
Node pg requires `sslmode=require&uselibpqcompat=true`; use verified certificates with
`verify-full` when configured. Preserve the shared `HOCUSPOCUS_AUTH_SECRET` across the cutover.

The relay reads its environment only through
[`config.mjs`](../linear-services/hocuspocus/config.mjs) and reports every
problem before it opens a socket. A relay with `HOCUSPOCUS_ALLOWED_ORIGINS`, or
a hosted one (Railway, a production `APP_ENV`/`GO_ENV`/`ENVIRONMENT`/`NODE_ENV`,
or the API's `HOCUSPOCUS_HOSTED=1`), requires the origin allowlist,
`HOCUSPOCUS_AUTHZ_URL` and `DATABASE_URL`. `HOCUSPOCUS_ALLOW_INSECURE=true`
runs without `HOCUSPOCUS_AUTH_SECRET` only off a hosted deploy.

The API supervises the relay process. If it exits without being asked to (a
crash, an OOM kill) the API starts it again on a new loopback port with capped
backoff; `/collab` answers 502 and `/readyz` 503 in between, and clients
reconnect on their own. After five consecutive exits that each came within a
minute of starting, the API process exits non-zero so the platform restarts the
whole service. API shutdown still sends the relay SIGTERM and waits for it to
flush documents; that exit is never restarted.

The hub carries WebSockets to the API on the same origin: an upgrade on `/ws`
(realtime rooms, `VITE_API_SERVER_URL` + `/ws`), on `/api/v1/ws` (the embedded
ERP's realtime socket), or on `/collab` and below is bridged to
`PAD_API_UPSTREAM` with `Origin` and the session cookie unchanged and the client
address rewritten exactly as for `/api`. The API still enforces its origin
allowlist. An upgrade on any other path is answered 404. So step 4 below can
also be `wss://linearbits.com/collab`.

The root image installs the relay directly from `linear-services/hocuspocus/`; app staging
includes its committed runtime and lockfile. During cutover, stop the old API and relay writers,
deploy the unified app, and verify both `/readyz` and collaboration persistence before reopening
traffic. Old standalone relay hostnames that previously used WebSocket `/` need an explicit rewrite
to `/collab`; a hostname alias alone does not change the WebSocket path.

Animation source changes ship with Learn. There is no separate animation publish
and no Module Federation CDN. Dev authoring is `AUTHORING_ENABLED=true` on the
Pad API (`make start` sets it). Production leaves it unset, so the deployed API
cannot write animation source.

## Embedded ERP on the Pad API

The ERP runs inside the Pad API process (`../linear-erp/backend`, compiled with `-tags erp_embedded` and
registered through the `backend/shared/erpcontract` plugin seam via
`backend/internal/app/subsystem_erp_embedded.go`; build with `-tags no_erp` to
compile the standalone Pad API with zero ERP code linked, see
[ARCHITECTURE.md](ARCHITECTURE.md)) on the Pad database. Its schema is part of
`linear-erp/backend/db/migrations/erp/` (and later `erp_` migrations), so the release
step (`server --migrate-only`) applies it with Pad's and `/readyz` reports
it with every other module migration (controlled by `MIGRATION_MODULES`: `shop` or `all`); see [DATABASE.md](DATABASE.md#embedded-linear-erp-schema).
In the default auto mode the ERP mounts when the database holds the `erp` schema. When it mounts, a failed
boot stops the API; only a build without ERP code starts without it. Jobs
behaves the same way. `ERP_ENABLED=true` also refuses a build or database without
ERP, and `/readyz` waits for ERP health. `ERP_ENABLED=false` keeps the runtime off. A boot that still sets the retired `ERP_DATABASE_URL` is
refused unless `ERP_ENABLED=false`; `RUN_ERP_MIGRATIONS`, `ERP_MIGRATIONS_DIR`,
`ERP_MIGRATIONS_TABLE`, `ERP_SUITE_SCHEMAS`, and `ERP_DECOUPLE_SUITE_FKS` are ignored. Production and staging
require `JWT_SECRET` and a matching RSA PEM pair in `JWT_PRIVATE_KEY` and
`JWT_PUBLIC_KEY`. Every environment requires `APP_ENV` and
`APP_ENCRYPTION_KEY`; the ERP no longer falls back to a key derived from
`DATABASE_URL`. Production also requires `RLS_BYPASS_DATABASE_URL`, a
`LOGIN NOSUPERUSER BYPASSRLS` role for cross-tenant work: without it the API
refuses to start, before migrating. The migrating role must be a superuser or
`BYPASSRLS`, or the RLS boundary migration refuses to run. See
[DATABASE.md](DATABASE.md#tenancy-and-row-level-security).

The first release with the ERP baseline creates the ERP tables on every
database it migrates (production included), so that deploy is a schema change:
take the restore point and approve it (`MIGRATIONS_APPROVED_THROUGH`). The
baseline creates only trusted extensions (`btree_gist`, `pg_trgm`,
`pgcrypto`), so the database owner needs no superuser.

Without the runtime, `GET /api/erp/status` answers 200 with `mounted: false`,
and the ERP routes that need it (`/api/erp/workspaces`, invitations, the admin
user view, `/api/v1/*`, `/api/platform/*`) answer 503 `erp_not_mounted` with
`Retry-After`. Check a deploy with `/readyz?detail=1` (`erp.mounted`,
`healthy`; pending migrations, the ERP's included, are in the migration
status).

ERP is served on the one public origin under `/erp`. The API passes `APP_URL`
(else `PUBLIC_APP_URL` / `APP_BASE_URL`) to ERP, so invitation, notification
and welcome mail link to `<APP_URL>/erp/...`, never to per-workspace
subdomains.

## Standalone scope backends

Each backend scope can also deploy independently from the parent workspace root (containing `linear-bits/`, `linear-erp/`, and `linear-job/`):

- **Core / Learn (`linear-bits`)**: Set `INTERNAL_SERVICE_JWT_SECRET` (min 16 bytes) to enable `/api/internal/v1/*`. The public web proxy (`web/scripts/production-server/padApiProxy.mjs`) blocks `/api/internal` and `/api/internal/*` (`404`), so keep Core's internal endpoints strictly on the private network.
- **Linear ERP (`linear-erp/backend/Dockerfile`)**: Build with `docker build -f linear-erp/backend/Dockerfile -t linear-erp-backend .` (its companion `Dockerfile.dockerignore` excludes `.env`, host binaries, and sibling apps). Run `erp-migrate` as a pre-deploy step with `MIGRATIONS_APPROVED_THROUGH` before starting `erp-server`. `HTTP_PORT` takes precedence over `PORT` (defaults to `8081`). `GET /api/internal/v1/billing/revenue-postings` currently returns `501 not_configured` until standalone reconciliation avoids claiming Core's leased outbox rows.
- **Linear Jobs (`linear-job/backend/Dockerfile`)**: Build with `docker build -f linear-job/backend/Dockerfile -t linear-jobs-backend .`. Run `jobs-migrate` as a pre-deploy step with `MIGRATIONS_APPROVED_THROUGH` before starting `jobs-server`. `jobs-server` requires `DATABASE_URL`, `CORE_API_URL` (or `CORE_PLATFORM_URL`), and `INTERNAL_SERVICE_JWT_SECRET` matching Core Platform, calling `/api/internal/v1/*` for session resolution, profiles, entitlements (`MeterLimit`, `MonthlyApplyCredits`, `GrantedByAnyPlan`, `LimitReachedBody`), user files, and learning evidence.
- **Hocuspocus standalone**: Set `HOCUSPOCUS_TRUST_PROXY_HEADERS=true` when running outside the Go supervisor behind a trusted reverse proxy so rate limits and pre-auth connection caps key by the proxy-appended client address.

## Full-topology recovery

Recover the unified app first because it owns migrations, seeds and application contracts;
include the ML gateway only when configured, and leave the optional worker disabled by default:

The committed upload excludes `web/tmp/` review renders; those local PDF files are not needed by the image and can exceed Railway's upload limit.

```bash
../linear-private/linear-bits/scripts/ship.sh --all --env production   # every target, the worker and db-backup included
../linear-private/linear-bits/scripts/ship.sh --only app,ml
../linear-private/linear-bits/scripts/ship.sh --list                   # what it knows about
```

`ship.sh` reports the database gate, each staged context, upload acceptance,
Railway wait, and total elapsed time so local preparation and platform delay are visible.

## Production database gate

The API applies pending migrations when it boots, so every `linearbits-app` deploy is a
possible schema change. Production requires both a restore point for a schema/seed
change and server-side migration approval.

App releases check the staged context, catalog configuration and deployment history before
taking a new backup. Changes to host or Study Journal migrations, canonical seed data,
migration startup code, or the image layout require a PostgreSQL 18 dump and a successful
scratch restore. For working-tree source uploads the gate also checks the staged database
files and pinned backend revisions. It validates the restore settings and migration approval
ceilings before starting the dump.

The gate compares ERP and Jobs backend inputs and private backend, deployment and overlay
inputs between the deployed and candidate commits. Frontend-only pins can skip the
rehearsal when the build layout and database inputs are unchanged. Missing required
history or an unfamiliar manifest requires a restore point.
Set `DEPLOY_DATABASE_BASE_REF` to the exact previously deployed app commit.
Without a verified base, the gate assumes a database change.

For private Postgres, use a logged-in Railway CLI and a registered SSH key.
[Railway CLI database connections](https://docs.railway.com/cli/connect)

```bash
BACKUP_DATABASE_RAILWAY_SSH=1 \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

The gate verifies the app database and owner through a scoped loopback tunnel.
It runs PostgreSQL 18 `pg_dump` inside the selected Postgres service so that
only the compressed archive crosses SSH. The server must have the app owner's
role and credentials in its Postgres environment. The gate checks the database
OID on both connections and verifies the downloaded archive by restoring it
through the tunnel into a temporary database. The scratch restore uses two parallel
jobs by default. Set `PRE_DEPLOY_RESTORE_JOBS=1` for a serial restore or select
up to four jobs when the database has capacity. Set `BACKUP_DATABASE_EXCLUDE_TABLE_DATA`
to a comma-separated list of table patterns (for example
`jobs.jobtrace_observations,legacy_jobs.*,legacy_linear_job.*`) to preserve schema while
excluding large historical or retired table payloads from the stream. A failed
stream stops the release.
The gate never retries with a full client-side export.

For a public connection, use the selected Postgres service's active TCP proxy
host and port and the database name from the live `linearbits-app` service's
`DATABASE_URL`. The Postgres service's default public URL can name a different
database. The gate verifies the proxy and the database name.

```bash
BACKUP_DATABASE_URL='<production Postgres public proxy URL for the live app database>' \
  DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \
  make ship-prod
```

In archive mode the gate compares against the staged commit. In working-tree mode
the comparison includes uncommitted migration edits. The gate also runs with
`--no-check`, and there is no way to ship schema without a restore point:
`SKIP_PRE_DEPLOY_SNAPSHOT` is refused.

**The API refuses migrations nobody approved.** In production
(`RAILWAY_ENVIRONMENT_NAME`, `APP_ENV`, `GO_ENV` or `ENVIRONMENT` is
`production`) the API compares its embedded migrations with
`public.schema_migrations` before applying anything. If any are pending, the
service variable `MIGRATIONS_APPROVED_THROUGH` must cover them — comma-separated
per-module ceilings (`base/001_extensions_and_ledger,identity/...,platform/...,erp/...,billing/...,learn/...,jobs/...,collab/...,video/...`)
or a module-qualified name/number when only one module has pending migrations. When it does not,
nothing is applied, startup fails with the list of what is pending, the health
check never passes, and the previous deployment keeps serving. With nothing
pending the variable is not read, so an ordinary release never touches it.

Both scripts set `MIGRATIONS_APPROVED_THROUGH` to the release's highest
migration themselves, in the same `railway variables set` that stamps
`BUILD_SHA`, when — and only when — the gate took a snapshot. A run the gate judged
"no database change" does not set it: that verdict depends on
`DEPLOY_DATABASE_BASE_REF` being right, and the API's check is what catches it
being wrong.

A push-built production API therefore boots only when its migrations are
already approved. To let one through by hand, take the restore point first
([RUNBOOK-DB-RESTORE.md](RUNBOOK-DB-RESTORE.md)), then:

```bash
railway variables set MIGRATIONS_APPROVED_THROUGH=<highest migration in the release> \
  --service linearbits-app --environment production
```

Development and local runs never need the variable.

## What is live

`railway up` uploads the **working tree**, not the commit — whatever is on disk
becomes the release, and the scripts warn when the tree is dirty. Either way the
deploy reports its own identity:

```bash
curl -s https://linearbits.com/readyz
# {"ok":true,"release":"<sha>","judge":{...}}
```

The hub image derives that release itself, from `RAILWAY_GIT_COMMIT_SHA` for a
push or `SHIP_BUILD_ID` for a `make ship` upload, and bakes it into **both**
stages — the bundle for Sentry, and a root-owned read-only file that `/readyz`
reads. Runtime service variables cannot override that file. Do not set
`VITE_BUILD_ID` as a service variable. Two traps are the reason:

- A service variable outlives the deploy that set it. `ship.sh` used to stamp
  `VITE_BUILD_ID`, so once the hub also built from pushes, every pushed deploy
  reported the last upload's SHA. It is a distinct name now, consumed only as a
  fallback behind `RAILWAY_GIT_COMMIT_SHA`.
- `VITE_BUILD_ID=${{RAILWAY_GIT_COMMIT_SHA}}` looks like the fix and is not:
  Railway resolved that template to empty even for a repo-sourced deploy, and
  `/readyz` reported `"release":null`. The Git SHA arrives as a **build arg**,
  which is why the Dockerfile takes it there.

If an environment still carries a legacy `VITE_BUILD_ID` service variable,
delete it only after an image with the baked identity is deployed and verified;
older images still use that variable as a compatibility fallback.

`/readyz` also covers the trusted judge and runner contract, including both
`CODE_RUNNER_AUTH_TOKEN` and `RUNNER_SESSION_SECRET`, so a healthy static shell
with a dead Run path never receives traffic. In production the hub refuses to
start without them (unless `CODE_RUNNER_DISABLED=true`, or a single unit
without `CODE_RUNNER_URL`), as it does without a usable `PAD_API_UPSTREAM`.
It reads its environment only through
[`production-server/config.mjs`](../web/scripts/production-server/config.mjs). Generate a different cryptographic
`RUNNER_SESSION_SECRET` for each environment and pass it through Railway only;
never bake it into the image or repository. Railway's own health check
uses it too. It also requires a usable `PAD_API_UPSTREAM`: a missing or
rejected upstream (public `*.linearbits.com` host, non-http scheme) stops a
production hub at boot, and elsewhere logs a `[pad-api]` warning and fails
`/readyz`, so a hub whose `/api` would answer 404 never receives traffic. `/healthz` is plain liveness.

`SKIPPED` from an explicit upload means Railway's watch patterns started no
container, and `ship.sh` fails on it. Check `watchPatterns` for that service.
When retrying an identical staged cohort after a transient failed build, set a
fresh safe marker such as `DEPLOY_RETRY_NONCE=retry-1` on
`../linear-private/linear-bits/scripts/ship.sh`; it changes only the watched cohort stamp while
preserving the exact app, backend, and asset SHAs.

## Public hostnames

Cloudflare manages DNS for the apex and `www` hosts. Keep the apex DNS-only and
proxy the `www` CNAME. Do not add a `*.linearbits.com` wildcard record. Each
catalog Worker uses a separate proxied DNS record and a zone route scoped to
`/catalog/*`. Keep custom domains, `workers.dev` and preview URLs disabled for these catalog Workers.

Courses, Encyclopedia and Runtime have separate static Workers. Preserve their
existing custom domains (`courses.linearbits.com`, `encyclopedia.linearbits.com`
and `runtime.linearbits.com`) when publishing. Set `workers_dev = false` and
`preview_urls = false` in each Wrangler deployment configuration and verify the
company URL after publishing.

Catalog images are same-origin `/catalog/…` on `linearbits-app`. The server proxies
that path to the `CATALOG_UPSTREAM` origin. Set this variable on the deployed
service before switching origins. Verify a catalog image and a video byte range
from the new origin and through the hub before retiring the previous endpoint.
Development servers without it read the published catalog through
`https://assets.linearbits.com`. Use `CATALOG_UPSTREAM=off` for bundled files only.
Never use the hub or its aliases, including `assets.linearbits.com`, as the hub's own upstream.
The only production catalog exception within the LinearBits domain is
`https://catalog-origin.linearbits.com`. It requires an independent Worker route
for `/catalog/*`. Older builds reject every LinearBits subdomain. Confirm that
the running build accepts this origin before changing `CATALOG_UPSTREAM`.

Export the target `CLOUDFLARE_ACCOUNT_ID` before publishing, deploying static
assets or deleting remote objects. Set `ASSETS_CDN_DIR` to the Wrangler project
and `ASSETS_R2_BUCKET` to the bucket bound in its configuration.
`npm run assets:publish` uploads missing objects and verifies their bytes in R2.
For a read-only inventory check, `npm run assets:publish -- --dry-run` uses
`ASSETS_PROOF_BASE` or falls back to `CATALOG_UPSTREAM`. Deletion checks require
`ASSETS_PROOF_BASE` to point directly to the Worker serving the target bucket.
A static mirror or hub response cannot verify deletion from R2.
For authored depth rooms, the publisher includes only the hash-locked PNGs in
`../linear-memory-language/catalog/designed/depth-room-preview-sources.json`. Publish them before a
deploy, then verify a selected `/catalog/memory-room-previews/` object through
the CDN and the same-origin proxy.
For Graph Workshop Memory Rooms, the publisher similarly includes only the eight
selected WebPs in `../linear-memory-language/catalog/designed/graph-workshop-scene-book-sources.json`. Verify a
selected `/catalog/scene-book/` object through the CDN and the same-origin proxy.
The browser maps legacy asset URLs to same-origin catalog paths.

### Catalog edge delivery

`linear-services/workers/catalog-edge/` serves its own catalog hostnames directly
from R2, reusing the assets Worker's immutable cache, conditional requests, and video
byte ranges. Objects absent from R2 fall back to `linearbits-app`'s direct Railway
hostname, which preserves bundled plates and width derivatives. Successful immutable
fallback objects enter the edge cache; HTML shells and redirects never become images.
Cookies, authorization, referrers, and unrelated query parameters are not forwarded.

Set `HUB_ORIGIN` to the app's direct Railway HTTPS origin for each edge deployment.
Without it the Worker serves only R2 objects. From `linear-services/workers/catalog-edge/`,
run `npx wrangler@4 deploy --var "HUB_ORIGIN:$HUB_ORIGIN"` for the default route.
Verify a full plate, bundled derivative, missing object, conditional request and video
byte range before repeating with `--env production` on the production route.
Leave the apex and its same-origin proxy unchanged. To roll back an edge deployment,
restore the previous Worker version on the affected hostname.

| Public route | Target |
| --- | --- |
| `linearbits.com` | production `linearbits-app` (Railway custom domain, DNS-only) |
| `www.linearbits.com` | Cloudflare Single Redirect, 308 to the HTTPS apex |
| `linearbits.com/catalog/*` | production app's same-origin catalog proxy |
| `catalog-origin.linearbits.com/catalog/*` | `linear-pad-assets-cdn` (R2 upstream for the proxy) |
| `catalog-static.linearbits.com/catalog/*` | `linearbits-catalog` (static mirror) |
| `catalog-edge.linearbits.com/catalog/*` | `linearbits-catalog-edge` (R2 with hub fallback) |
| `catalog-edge-production.linearbits.com/catalog/*` | `linearbits-catalog-edge-production` (R2 with hub fallback) |

Pad API is same-origin. The unified app proxies `/api/healthz`,
`/uploads/public/*`, and the relevant WebSocket routes to its embedded services.
The hub drops every visitor `X-LinearBits-*` header and restates only what the
edge Worker vouched for with `EDGE_PROXY_SECRET`: the client address and
`X-LinearBits-Country`, which picks the regional price book.
Page shells send `frame-ancestors 'none'`, except `/embed/*` and `/book/*`
(the iframe snippets the app hands out), which any HTTPS site may frame.
For a browser's same-origin `GET /new`, the Learn proxy supplies the public
origin to Pad because browsers omit `Origin` on that request and Pad requires
an allowlisted origin before issuing a room code.

The hub gives request headers 10 seconds on every route. A request body gets 20
seconds on the static, runner and judge routes and the API's own five minutes
on the paths proxied to it, so a slow upload (a feedback screenshot from a
phone) is not cut off by the hub before the API would have accepted it. The hub
waits just past the API's five-minute write timeout for an answer, and 10
seconds for the connection itself.

The Cloudflare rule `Redirect www to HTTPS apex` matches `http*://www.linearbits.com/*`
and redirects to `https://linearbits.com/${2}` with query preservation enabled.
The second wildcard captures the path. Both HTTP and HTTPS requests reach the
apex in one hop. The `www` CNAME retains its Railway target for DNS rollback.

Keep the Worker route patterns in `linear-services/workers/*/wrangler.toml`
in sync with Cloudflare.

```bash
curl -sSI https://linearbits.com/ | grep -i content-security-policy
curl -sSIL 'http://www.linearbits.com/learn/studio?item=quick-sort&focus=problem' | grep -Ei '^(HTTP/|location:)'
curl -sSIL 'https://www.linearbits.com/learn/memory/rooms?utm_source=email' | grep -Ei '^(HTTP/|location:)'
curl -sS https://linearbits.com/api/healthz
```

Read the current hashed image from the public room's HTML. Its same-origin
catalog response should be `200`, have an image content type, and include
`immutable` in `Cache-Control`.

```bash
(
  set -euo pipefail
  hub=https://linearbits.com
  room_image=$(curl -fsS --max-time 15 "$hub/learn/memory/rooms" \
    | grep -Eo 'src="/catalog/[[:alnum:]/_.-]+\.[[:xdigit:]]{12}\.(avif|jpe?g|png|webp)"' \
    | sed -nE '1s/^src="([^"]+)"$/\1/p')
  curl -fsSI --max-time 15 "$hub$room_image" \
    | grep -Ei '^(HTTP/|content-type:|cache-control:)'
)
```

Deploy the assets Worker only when its source or `workers_dev` contract changes
(`npx wrangler@4 deploy` in `linear-services/workers/assets-cdn`). It answers a
single `Range` with 206 straight from R2 and never caches a partial response;
catalog `.mp4` depends on that in Safari, and the service worker leaves catalog
video to the network for the same reason.

```bash
curl -sI -H 'Range: bytes=0-1' "https://linearbits.com/catalog/<path>.<sha12>.mp4" \
  | grep -Ei '^(HTTP/|content-range:|accept-ranges:)'
```

Hashed build output under `/assets/` is served `immutable`; files copied from
`public/assets/` keep their authored names and are not, including ones whose
name ends in something hash-shaped (`logo-icon-256.webp`).

## Client addresses and rate limits

The Pad API keys its per-address limits (sign-in, sign-up, password reset, guest
sessions, writes) on the client address. In production it believes a forwarded
address only when the request also carries the shared edge secret, so the web
server (the hub) and the API need the same two settings:

| Variable              | Value                                 |
| --------------------- | ------------------------------------- |
| `TRUST_PROXY_HEADERS` | `true`                                |
| `EDGE_PROXY_SECRET`   | the same random value, one ASCII line |

In the unified app, set both once on `linearbits-app`: the supervisor passes its
environment to the API it starts. When you run the web server and the API as
separate services, set both on each.

On `/api` the hub drops every visitor-supplied `X-Forwarded-For`, `Forwarded`,
`X-Real-IP`, `CF-Connecting-IP` and `X-LinearBits-*` header, then sends the one
address it resolved next to the secret. Without the pair the API sees only the
hub's own address, every visitor shares one bucket per limit, and a few requests a
minute from anyone lock everyone out. A mismatch is safe but has the same effect.
The single-unit `linearbits-app` image defaults `TRUST_PROXY_HEADERS` to
`false` in production, so set it there explicitly.
Each service logs one warning at startup when its half is missing or unusable (the
hub's starts with `[client-ip] WARNING`; the backend's names the missing
variables); `/readyz` never fails on it, because Railway's deploy health check
uses it. With separate services, set the secret on the API first, then on the hub.

An IPv6 caller is keyed by its /64, since one host can send each request from a
new address in its prefix. General `/api` reads and writes each have a
per-session budget under a wider per-address ceiling (writes: 120 a minute per
session, 1,200 per address; reads: 600 a minute per session, 6,000 per address),
so a classroom behind one NAT does not share one bucket; a request without a
session counts as the address's single anonymous client. `API_RATE_LIMIT` scales
these budgets (writes at 1×, reads at 5× and 50×), but the read budgets never
drop below 600 and 6,000: one memory-room load is about 50 reads. CORS preflights spend no budget and are cached for 10 minutes.
`/healthz` and `/readyz` share 120 probes a minute per address (loopback is
exempt), and `/readyz` resolves an admin session cookie for its detail at most
20 times a minute per address, past which it answers the public body. The
limiters live in each process: a second replica multiplies every budget. The
ERP's own limits (`/api/v1`) are shared between processes.

When the hub returns `The API origin is unreachable.`, its `[pad-api] upstream request failed`
log records the network error code, whether the request was a health/readiness probe, and elapsed
milliseconds. Connect and idle deadlines have distinct `UPSTREAM_CONNECT_TIMEOUT` and
`UPSTREAM_IDLE_TIMEOUT` codes. These diagnostics omit request paths, queries, headers and error
messages so credentials and user data do not enter the log.

## Rollback

Restore the last known-good artifact from Railway's deployment history, or
redeploy a known-good commit:

```bash
../linear-private/linear-bits/scripts/ship.sh app --env production --from-commit <full sha> --no-check
```

Before you run it:

- Fetch `main` here, and fetch the sibling repositories so that the commits this release pins in
  its `.github/workspace-revisions.json` exist locally.
- Check out `linear-private` at the commit the release pins.
- Add `--allow-branch-mismatch` only if the commit is not on `main`.

Do not run the script from an older checkout without `--from-commit`. The branch check refuses a
HEAD that is not the pushed `main` tip, and staging refuses sibling commits that are no longer
branch tips. `--no-check` skips the preflight, not the [database gate](#production-database-gate).

An older release does not become ready against a database that has newer migrations, whichever way
you roll back. Never roll a database back by deleting migrations — restore into a new target and
follow [RUNBOOK-DB-RESTORE.md](RUNBOOK-DB-RESTORE.md). After any rollback, rerun
`/readyz` and the smallest smoke that covers the incident path.

## Railway config

The unified app and ML services use the named partial in
`../linear-private/linear-bits/.railway/railway.ts`, with no Config File Path in `production`. Their
variables are documented in `../linear-private/linear-bits/.railway/VARIABLES.md` (maintainer checkout).
This repository has no Config as Code file: no upload carries a
`railway.toml` or `railway.json`. Keep the single-replica and Hocuspocus
watch-path settings in the IaC file.

The app build context is listed once in `scripts/lib/app-context.json`.
The private `ship.sh` and `stage-app-context.sh` wrappers stage from it; companion sources
are added by `stage-release-dependencies.mjs`. Update the context list and root `Dockerfile`
together when adding runtime inputs. A changed list reaches Railway's watch patterns only
through a reviewed `railway config apply`.

`../linear-private/linear-bits/.railway/railway.ts` is the single Railway Infrastructure as Code file for the
`production` environment, managing `linearbits-app`, `linearbits-ml`, `db-backup`
(recurring schedule paused), optional `ai-apply-worker` (`workerEnabled = false`), and the
isolated service definitions (`linearbits-core`, `linearbits-learn`, `linearbits-erp`,
`linearbits-jobs`, gated behind `splitServicesEnabled = false` ahead of Cloudflare
`linear-services/workers/platform-edge/worker.mjs` edge cutover). Self-hosted single-shop installs
use `Dockerfile.shop` and `docker-compose.shop.yml` via `scripts/self-host/self-host.sh`.
It exports the named `linear-pad` partial and leaves variables unmanaged so sealed values
remain in Railway.

For a configuration change, update `../linear-private/linear-bits/.railway/railway.ts`, review `railway config plan`,
and apply to the linked `production` environment. Never apply a plan that adds or
destroys unrelated resources, changes sealed variables, or unexpectedly changes a
service source or domain.

```bash
nvm exec 24.19.0 npm run check:railway-config
railway link --project "<project-id>" --environment production
nvm exec 24.19.0 railway config plan
nvm exec 24.19.0 railway config apply --yes
```

`make check` typechecks the IaC file. `railway config plan` is a separate,
read-only check against live Railway state. Railway does not read IaC during an
ordinary upload: apply it explicitly when the configuration changes. The staging
scripts exclude any stray `railway.toml` so Config as Code stays clear.

### Prebuilt memory-room image sizes

`node scripts/assets/build-catalog-image-variants.mjs` creates 320/800/1280px and full-width WebP copies of
SHA-verified selected depth-room PNGs under ignored `../linear-memory-language/catalog/generated/image-variants/`
and writes the compact runtime index. Originals remain unchanged and immersive zoom
requests the original. Generation requires the pinned workspace dependencies and local
selected source PNGs; it performs no uploads or live transformations.
Run `node scripts/assets/build-catalog-image-variants.mjs --check` to verify dimensions and
hashes, then `node scripts/assets-publish.mjs --manifest-only` and review the manifest.
After deployment authorization, publish with
`node scripts/assets-publish.mjs --only-prefix=image-variants/` and require its remote
inventory proof before building Learn with `VITE_CATALOG_IMAGE_VARIANTS=true`.
The flag defaults off so an app release cannot reference unpublished derivatives; the
root `Dockerfile` declares it as a build argument defaulting to `false`, so ops flips it
as a Railway build variable (or `--build-arg`) once the inventory proof passes. With it on, a
memory-room preview shows the 800px WebP as its `src` (srcset beside it) and falls back to the
original PNG when the WebP fails to load.
Validate small previews, ordinary study plates and full-resolution immersive zoom against
staging/production previews; disable the build flag to roll back image selection.

### Private résumé source activation

Keep `RESUME_OBJECT_STORAGE_PRIMARY` unset until the migrations and all source readers
are deployed to every API replica. The default retains database copies. After a database
backup and development validation, enabling it on the S3-backed API releases only verified
copies, including a bounded backfill of linked existing originals. It cannot activate on
local disk. Validate upload, source download, reprocessing, tailored-variant attachments,
employer applications, trash restore, and account erasure; inject an object-store outage
and confirm errors do not submit empty files. Confirm bucket access, retention and recovery
before production activation, which requires deployment authorization.

Disabling the flag stops further releases while the new readers continue serving objects.
After any release, do not roll back to a binary that only reads database bytes; restoring
that binary requires rehydrating and verifying every released source first. Keep the new
reader path during rollback. Monitor database fallback volume, verification failures,
`original_file_verified_at`, bucket errors and résumé housekeeping health.

## Self-hosted AI Apply worker

`../linear-job/browser/services/ai-apply-worker/` is an opt-in, single-account worker with one active
application at a time. Install it using [BUILD.md](BUILD.md). The existing server remains
responsible for account entitlement, queue claims, pacing, answers and submission evidence.
Use a dedicated unprivileged OS account and a separate private browser profile for each
connection; never mount a personal browser profile. On a server, isolate browser network
access from infrastructure metadata and private services, allowing the configured API explicitly.
This first worker is a local/self-hosted pilot, not a managed multi-tenant service.

Save a Job Companion connection token in a private file readable only by the worker user.
Set `AI_APPLY_API_URL` to the deployment that issued it. With Node and Chromium installed, run
the worker with the token file and dedicated profile.

```bash
AI_APPLY_TOKEN_FILE=/absolute/private/connection-token \
AI_APPLY_PROFILE_DIR=/absolute/private/apply-worker \
AI_APPLY_API_URL=https://learn.example.com \
npm --prefix ../linear-job/browser/services/ai-apply-worker start
```

Starting the worker authorizes processing this account's already-enabled AI Apply queue.
Keep the account's normal extension runner off when assigning that queue to this worker.
The worker uses Chromium's sandbox and no exposed remote-debugging TCP port. The connection
token stays in extension session storage; the profile stores an irreversible connection binding,
site sessions and runner recovery state. Reusing it with a different token or API is rejected.
Token rotation requires a separate profile. Protect and retain the old profile until pending
submissions and handoffs have been resolved.

`-- --once` processes at most one queued application and exits. Normal mode checks every
five seconds, subject to server pacing. `-- --headed` opens Chromium on a host with a display,
allowing a user to finish a blocked form in its original session. CAPTCHA/consent/unknown-answer
handoffs and pending submission reports stop further claims; that pause persists across restarts.
Review the application and its evidence in Jobs before using `-- --resume` to allow new work.
Resume acknowledges that handoff even when the queue is empty. Any undelivered submission report
must reach the API before the worker can claim another application. Resume does not automatically
resubmit the interrupted application. Headless workers have no
remote interactive handoff viewer; use the same profile on the host with `-- --headed`.
SIGINT/SIGTERM request a runner stop before closing Chromium. Logs contain only runner state and
run identifiers, never form values or tokens. Do not expose browser profiles or control ports publicly.

Live activation, paid infrastructure and deployment still require explicit authorization.
Fixture verification proves browser execution only; real-employer success rates, server cost per
successful application, and Linux-host acceptance must be measured before a customer rollout.
