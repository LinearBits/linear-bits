# Development

This guide covers local setup and daily work on LinearBits: the Learn web app (`web/`) and its Go
API (`backend/`), which these docs also call the Pad API.

- New contributor: follow [Standalone contributor setup](#standalone-contributor-setup).
- Daily work: read [Choose a run mode](#choose-a-run-mode), then
  [Start the application](#start-the-application).
- Something failed: see [Troubleshooting](#troubleshooting).

## Choose a run mode

| Command | Starts | Needs | Use it for |
| --- | --- | --- | --- |
| `make community-dev` | Learn, API with embedded collaboration, catalog fixtures, its own PostgreSQL 18 container | Node.js, npm, Go, Python 3, Git, OpenSSL, `curl`, `lsof`, Docker with Compose v2 | First setup, and changes that need saved data without configuring anything |
| `make dev` | Learn only | Node.js, `make install` | Interface work that does not need an account or saved data |
| `make start` | Learn and API with embedded collaboration | `make install`, Go, Python 3, Perl, `curl`, `lsof`, and a PostgreSQL 18 URL in `backend/.env` | Daily full-stack work against your own database |
| `make dev-ml` | The `make start` stack and the Python helpers | Everything above and `uv` | Work on `ml/services/pad` |

`make community-dev` uses its own ports and database, so it can run beside `make start`. `make dev`,
`make start` and `make dev-ml` stop whatever already listens on their ports.

### Local ports

| Port | Service | Started by |
| --- | --- | --- |
| 4431 | Learn, contributor stack | `make community-dev` (`PAD_DEV_WEB_PORT`) |
| 8170 | API, contributor stack | `make community-dev` (`PAD_DEV_API_PORT`) |
| 4490 | Catalog fixtures, contributor stack | `make community-dev` (`PAD_DEV_CATALOG_PORT`) |
| 4321 | Learn | `make dev`, `make start` |
| 8070 | API and `/collab` | `make start`, `make backend` |
| 8092 | Pad Python helpers | `make dev-ml` |
| 8091 | Résumé parser API | `make resume-parser-dev` |
| 4390 | Local catalog files for authoring | `npm run assets:serve` (`ASSETS_CDN_PORT`) |
| 4410 | Linear Video Studio (sibling `../linear-video`, Node 20) | `make workspace-tui` (disabled by default) or `npm --prefix ../linear-video start` |
| 2000 | Optional Piston sandbox | `make piston-up` |
| 8080 | Production-shaped image | [Self-hosted Compose stack](DEPLOYMENT.md#one-machine-with-docker) (`APP_PORT`) |

## Prerequisites

- Node.js `24.19.0` (pinned in `.nvmrc`) and npm `11.17.0`
- Go `1.26.11` for the API in `backend/`
- PostgreSQL 18 for ordinary local development; the isolated audit requires the `psql`, `createdb`, and `dropdb` client commands
- Docker for optional local PostgreSQL and Piston. Collaboration runs inside the Pad API. The isolated audit starts a separate local Hocuspocus process
- Python 3 to prepare the API's native rules library, and Python 3.11 or newer for the release contract checks
- `uv` for workspace ML/resume checks
- FFmpeg, including `ffprobe`, for the backend audio checks
- Go, Git, `make`, `curl`, `lsof`, OpenSSL, Perl with POSIX support, `rg`, and `shasum` for the isolated completion audit
- standard Unix commands: `tee`, `grep`, `sed`, `find`, `sort`, `readlink`, and `awk`
- Pad ML lives in the checked-in `ml/` uv workspace. Optional sibling checkouts are `../linear-erp` (ERP), `../linear-job` (Jobs), `../linear-browser-extension` (browser extensions), `../linear-mcp` (MCP CLI, bridge, and ecosystem manifests), `../linear-memory-language` (Memory Language sources, its reader and room UI, and Big O City), `../linear-runtime` (the published mirror of `packages/anim-runtime`) and `../linear-private` (maintainer deploy tooling); see `scripts/workspace/manifest.json`. Games (`/games`), the company site (`/company`), Big O City (`/learn/memory/city`), palaces (`/learn/memory/palaces`), the résumé parser (`/jobs/resume-parser`) and the ERP modules (`/erp/<id>`) all run inside Learn on the same dev server (`:4321`)
- Catalog text lives in `../linear-memory-language/catalog/designed/`. Raster, video, and audio stay gitignored and publish through the existing `/catalog` worker
- Animation packages live in `packages/anim-*`. The Hub is `/learn/animation-hub` on a development build, visible only to admin accounts (the nav entry and the route both check `canOpenAdminConsole`). `make start` sets `AUTHORING_ENABLED=true` on the Pad API so admin saves write `packages/anim-animations` on disk. Production leaves that variable unset

The Animation Hub uses the configured Pad API origin. Restored drafts keep their original save
revision across reloads so an author can review conflicts with newer edits on disk.

## Standalone contributor setup

To start with a lightweight checkout, set `REPOSITORY_URL` to the Git URL of your fork and run:

```bash
git clone --filter=blob:none "$REPOSITORY_URL" linear-bits
cd linear-bits
```

The local stack uses catalog fixtures. Before installing packages, `make community-dev` and `make install` fetch the courses and encyclopedia repositories into `../linear-courses` and `../linear-encyclopedia`. For a manual `npm ci`, run `node scripts/release/prepare-courses.mjs` first. Set `LINEARBITS_COURSES_REMOTE` and `LINEARBITS_ENCYCLOPEDIA_REMOTE` to use fork URLs. Existing checkouts stay in place.

From a fresh checkout, activate the Node version in `.nvmrc`, start Docker with Compose v2, and install Go (see `backend/go.mod`), Python 3, `openssl`, `curl`, and `lsof`. Then run:

```bash
make community-dev
```

Open http://127.0.0.1:4431. The launcher installs from both npm lockfiles, builds the Pad API, and runs the embedded collaboration relay against a dedicated PostgreSQL 18 Compose volume. It migrates and seeds the database using the API's canonical embedded lifecycle. Sign in as `community-admin@localhost.example` using the generated password in `.local/community/admin-password`. Set `PAD_DEV_ADMIN_EMAIL` before the first start to use a different owner and email domain for that checkout.

Set `PAD_DEV_SKIP_INSTALL=1` to reuse installed workspace and collaboration dependencies when iterating locally.

In GitHub Actions, the community smoke test uses a disposable native PostgreSQL 18 cluster when available and removes it on exit. It falls back to Docker Compose. An explicit `PAD_DEV_DATABASE_URL` still takes precedence.
Set `PAD_DEV_REDIS_URL` to a dedicated loopback Redis server to test ERP device pairing and cashier sessions.
Set `PAD_DEV_API_RATE_LIMIT` for high-volume local browser route sweeps.

The API and catalog fixtures bind to loopback on ports 8170 and 4490. Override the three ports with `PAD_DEV_WEB_PORT`, `PAD_DEV_API_PORT`, and `PAD_DEV_CATALOG_PORT`. Compose assigns PostgreSQL a loopback port. To use an existing PostgreSQL 18 server instead, set `PAD_DEV_DATABASE_URL` to a dedicated loopback database and include the database user in the URL. The API migrates and seeds that database. Ctrl+C stops the services started by the launcher and retains the database for the next run. Logs and local credentials live under `.local/community/` or `PAD_DEV_STATE_DIR`. Use the same setting for the smoke check and keep the state directory with its database.

The starter stack uses local artwork fixtures for missing catalog media. It starts with remote judging and the hosted catalog fallback disabled, and runs without OAuth, billing, mail, or commercial providers. See the [code runner](code-run.md) and service-specific docs for optional development features. For local OAuth outside the starter stack, set `PAD_API_DEV_UPSTREAM` when the Pad API listens on a custom port.

With this stack running, `node scripts/community-smoke.mjs` checks Learn, API readiness, collaboration, a seeded problem, the local catalog proxy, runner isolation, and signed-in bookmark persistence. Fast PR checks use the lightweight checkout. The **Community setup** workflow verifies the full source export, including preview artwork, after pushes to the default branch and on manual dispatch.

For catalog authoring, `npm run assets:serve` serves your local catalog files.
Set `ASSETS_ALLOW_PROD_FALLBACK=1` when authoring against the LinearBits CDN
and you want misses forwarded there.

## Install

```bash
make install
```

`make install` fetches the course and encyclopedia checkouts if they are missing, installs the npm
workspace, and links the animation packages. Run it again after `package-lock.json` changes.

## Multi-repository workspace control plane

Run `make arch` from a project's root to check its source boundaries. In this repository the
command checks the Go backend, Python services and web application in that order.

When developing across this repository and the optional sibling checkouts (such as `linear-erp`, `linear-job` and `linear-browser-extension`) listed in `../linear-bits.code-workspace`, drive workspace checks from `linear-bits`.

```bash
make workspace-list        # list workspace checkouts and presence
make workspace-sync        # rebuild workspace packages, reinstall, refresh derived outputs
make workspace-check-sync  # fail on any derived output or workspace metadata drift
make workspace-verify      # run typecheck, tests, and audits across workspace targets
```

The workspace registry lives in [`scripts/workspace/manifest.json`](../scripts/workspace/manifest.json).
Foundational libraries, kits, and extensions live directly in this repository's npm workspaces (`packages/`, `extensions/`) and `go.work`, while `../linear-courses` (the 7 `@linearbits/course-*` packs), `../linear-encyclopedia` (`@linearbits/encyclopedia`), `../linear-erp` (with its data add-ons in `addons/`), and `../linear-job` live as sibling repositories.

### Shared modules for standalone checkouts

Run `node scripts/portable/sync.mjs` to check the copies used before npm installation and by pinned SDK builds. Edit the canonical module in `scripts/portable/`, the language curriculum in `packages/sdk/src/plugin/`, or the course inventory in `../linear-courses/scripts/lib/`. Run the same command with `--write` to refresh the corresponding files in each consumer’s vendor directory.

The standalone architecture checks in Browser Extension, Encyclopedia, MCP, Private, Runtime and
Video use a portable copy of the import scanner from `packages/arch-tools/src/lib/moduleSpecifiers.mjs`.
The same sync command verifies those copies.

Run `node scripts/portable/recording-media.mjs` after installing workspace dependencies. It checks the Studio browser bundle and the compiled Creators fallback for older recording-tools archives against `packages/recording-tools/src/browserMedia.ts`. Use `--write` to rebuild both. Creators uses the workspace source directly when that module is available.

Both checks skip absent sibling repositories. Add `--strict` in the full maintainer workspace to require every consumer.

## Start the application

```bash
make dev           # Learn only: http://localhost:4321
make start         # Learn + Pad API (collab at ws://localhost:8070/collab)
make dev-all       # Learn + Pad API, collab relay left off
make dev-collab    # same as make start
make backend       # Pad API only (:8070); keeps running if the terminal closes
make backend-stop  # stop the API started with make backend
```

To record LinearBits with off-page recording controls and a floating teleprompter, build the
optional extension from the sibling `../linear-browser-extension` repository (`extensions/creators`):

```bash
npm --prefix ../linear-browser-extension run build:creators
```

Its background, page-bridge, layout, and import tests run with
`npm --prefix ../linear-browser-extension run test:creators`. After a build,
`npm --prefix ../linear-browser-extension run test:browser -w @linearbits/extension-creators` loads
`../linear-browser-extension/extensions/creators/dist/` into a headless Chrome
over CDP and drives the dock, the page, and the prompter (it skips when Chrome is not installed).
An unpacked install keeps running the build Chrome loaded until the extension reloads; the
extension's Settings page shows the running and on-disk build and reloads to the new one.
The release ZIP (store submission) and the site download carry the store manifest. Drawing tools
work on ordinary HTTP and HTTPS pages. Script exchange is limited to trusted origins configured
when packaging the extension. Store listing copy, screenshots and privacy-tab answers live in
`../linear-browser-extension/extensions/creators/listing/store-listing.md`. The script studio is optional: with no
studio URL in Settings, the prompter takes pasted or written scripts and no Studio links show.

The build writes the unpacked extension to `../linear-browser-extension/extensions/creators/dist/` and a
versioned ZIP to `../linear-browser-extension/extensions/creators/release/`, and `npm --prefix web run sync:capture-extension`
copies and customizes the site download from `../linear-browser-extension` to
`web/public/downloads/linearbits-capture-extension.zip` (skipping cleanly when the sibling repo is absent unless `LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE=1`). In `chrome://extensions`, enable
Developer mode and load unpacked from `dist/` or the extracted ZIP, then reload already-open
recording tabs. The app's `/capture-extension.html` page has the download, installation steps, and
privacy details. See [browser extension builds](BUILD.md#browser-extensions) to set trusted origins.

On a LinearBits page, the Chrome toolbar icon (⌃⇧D on macOS) opens the **dock**: a separate window
docked at the bottom of the screen with the tools, split-button menus (Mark, Shapes, Focus, Privacy,
ink, Stage), undo/redo/clear, the **Prompter** toggle, **Layout**, and **More**. The dock never draws
on the page; only the marks do. **Layout → Arrange windows** puts the prompter under the camera, the
page in the middle at an exact 16:9 viewport (optionally in a chromeless window), and the dock along
the bottom, then shows the OBS crop. In OBS use macOS Screen Capture with method **Window Capture** on
the page window; Display Capture records the controls too. The prompter reads a pasted script or one
sent from the configured script studio, and the dock's Prompter menu and ⌃⇧Space drive it remotely.
By default the prompter opens pinned above every app (Picture-in-Picture, one per browser); drag it
under the camera once. Right-click a LinearBits page for Spotlight, Zoom, Frame, Blur or Hide this.
While a drawing tool is active the page takes tool letters and 1–8 ink; `` ` `` folds the dock to a
slim strip.
No script studio is set by default (Video Creatives left Learn); set one in extension options, such as
Linear Video Studio at `http://localhost:4410/creatives`. Prompter bookmarks and retakes save to the
signed-in script while its Studio tab is open; if the tab is closed, they merge when that script is
opened again. Chrome internal pages and browser UI do not accept content scripts.

`make backend` detaches the API and starts it again if the process exits. Logs are
`.local/logs/pad-api.log`. `make start` still stops the API when that stack is stopped.
It clears `RESEND_API_KEY` and `SMTP_HOST` so the email workers cannot mail the profiles in the
local database; run `PAD_API_SEND_MAIL=1 make backend-restart` to test real sends.

Outside a hosted deploy (no `RAILWAY_ENVIRONMENT`, `NODE_ENV` not `production`) the API and the
embedded relay both admit any `http(s)://localhost`, `127.0.0.1` or `[::1]` browser origin, so a
Learn dev server on a port that `ALLOWED_ORIGINS` predates can still mint a collab token and open
the `/collab` socket. A second Learn instance on `127.0.0.1` (a different cookie host) is the
quickest way to drive a guest next to a signed-in host on `localhost`.

Use `make help` for specialized Admin, Job, ML, and resume-parser targets. The admin console (`/admin`)
and Jobs (`/jobs`) run inside Learn under `make start`; `make resume-parser-dev` starts only the résumé NLP API
(`:8091`) for the `/jobs/resume-parser` screen, and `make smoke-split` probes `/games`, `/company` and
`/jobs/resume-parser` on Learn.

For local Job Companion pairing, build the extension with `JOB_COMPANION_WORKSPACE_ORIGIN` set to
the web origin. When `VITE_API_SERVER_URL` points to a loopback API on a separate port, Vite
proxies the extension endpoints and site configuration through the same web origin.

### Local ML

```bash
make dev-ml        # Learn + Pad API + Pad Python helpers (:8092)
```

`make dev-ml` and the `ml-pad` process of `make workspace-tui` (enabled with `ml-resume`; the
Pad API waits for neither to be healthy) serve the deterministic Pad helpers from the checked-in
`ml/` workspace. No helper loads a trained model: local model training and artifact serving were
retired, and Pad answers `410` for a retired capability. `make ship-ml`
(`../linear-private/linear-bits/scripts/ship.sh ml`) deploys the same helpers and the résumé
parser as the `linearbits-ml` gateway; see [the gateway deploy instructions](../ml/docs/deploy.md).

Learn serves paintings and portraits at same-origin `/catalog/…`. Its Vite dev server
proxies that path to the assets host, the same way the production hub does.
Use `npm run assets:serve` and `VITE_ASSETS_URL=http://localhost:4390` only while authoring webps that
are not published yet.

After starting a local stack, check every current runtime dependency without printing credentials:

```bash
make learn-doctor
```

The doctor reports Learn, Pad API liveness/readiness, PadML, the collab relay on the API, catalog image delivery, runner status,
token minting, and the capabilities that are not available. It does not start services or repair an
existing database.

## Native iOS and Android app

The mobile apps live under `apps/` in the separate [`linear-mobile`](https://github.com/LinearBits/linear-mobile) repository (`apps/linear-learn`, `apps/linear-erp`, and `apps/drive-companion`), which is not part of this
repository or its source export. The commands below need that checkout beside this one
(`../linear-mobile`) so `apps/linear-learn`'s imports of `web/` and `packages/shared/` resolve. Use Node
`24.19.0` (`nvm use` inside `../linear-mobile/` reads its version pin), then run from this
repository's root:

```bash
make -C ../linear-mobile learn-install
npm --prefix ../linear-mobile run learn:start
npm --prefix ../linear-mobile run learn:ios
npm --prefix ../linear-mobile run learn:android
# Or for standalone Linear ERP:
make -C ../linear-mobile erp-install
npm --prefix ../linear-mobile run erp:start
npm --prefix ../linear-mobile run erp:ios
npm --prefix ../linear-mobile run erp:android
```

The `start` script opens Metro for an installed native development build.
The `ios` and `android` scripts build the native development client and launch it on an available
simulator or emulator. iOS needs Xcode, CocoaPods, and an installed simulator runtime. Android needs
an Android SDK and a connected device or emulator. Expo generates the ignored native projects from
`app.json` and `app.config.js`.
Run `npx expo start --dev-client` from `../linear-mobile/apps/linear-learn/` (or `../linear-mobile/apps/linear-erp/`) to reopen an installed development build.
For a simulator-only loopback server on this Mac, use
`NODE_OPTIONS=--dns-result-order=ipv4first npx expo start --dev-client --localhost --port 8185`.
This avoids a Node 24 localhost mismatch where Metro listens on IPv6 but advertises IPv4 bundle URLs.

The default API and web ports match the loopback contributor stack. Copy
`../linear-mobile/apps/linear-learn/.env.example` to `../linear-mobile/apps/linear-learn/.env.local` (or the equivalent inside `apps/linear-erp/`) to use a
different host. `EXPO_PUBLIC_API_ORIGIN` must match an Origin allowed by the API. Set
`EXPO_PUBLIC_WEB_URL` when the public website has a separate origin for links and catalog artwork.
Physical devices need a host they can reach, and the Android emulator can use `10.0.2.2` for a host API.
`EXPO_PUBLIC_SUPPORT_EMAIL` overrides the default Help link. Expo embeds public settings in the
client bundle.

Set `EXPO_APP_NAME`, `EXPO_APP_SLUG`, and `EXPO_PUBLIC_APP_IDENTIFIER` for a separately installed
app. The name appears in the installed client and in its interface. Set `EXPO_APP_OWNER` and
`EXPO_EAS_PROJECT_ID` when building under your own EAS project. The app identifier also becomes
the custom native OAuth scheme unless
`EXPO_PUBLIC_NATIVE_AUTH_SCHEME` is set. Use the same exact value for `NATIVE_AUTH_SCHEME` on its API.

The optional `web` command is a layout preview using React Native Web; it does not establish native
acceptance. A web preview needs an API origin that permits its browser Origin, or a local same-origin
proxy. Password accounts sign in directly in the native app. Google/GitHub sign-in uses the system
browser and requires native OAuth capability from the backend; Expo Go cannot handle this app's
registered callback. Email account creation and password-reset requests are available from Account;
reset requests do not create passwords for OAuth-only accounts.
The existing email delivery still links to the website. The app can handle its own
`/reset-password?token=...` route through an appropriate custom-scheme link, but universal links are
not configured for the website host. Password creation/reset enforces the backend's 8–72 UTF-8-byte
policy, and successful native reset removes the token from navigation before continuing.

Use Learn for course discovery and enrollment, Practice for checkpoints or published problems, and
Saved & review for bookmarks, due reviews, and mistakes. Library links accept only `saved`, `review`,
or `mistakes` in the `tab` query parameter. Native problem questions are local reasoning practice;
use checkpoints for server-scored results. Review ratings update the backend schedule, while the
optional written recall draft is not submitted.
Problems can open the native code editor when the deployed runner is available. It supports Go,
Python, Java, and TypeScript through canonical harnesses, with token balance and cost shown before
execution. Use function parameter names as JSON keys; valid JSON alone does not guarantee correctly
typed arguments. A retry preserves the prepared execution; Start a new run instead clears that retry
and still requires a separate Run press before another purchase.

User edits to source and input save on the device, separately for each API origin, verified account,
and problem. Wait for Saved on this device before testing restart restoration. Storage failures stay
visible and do not count as saved; the web preview explicitly keeps drafts only in its current session.
Current problem access must succeed before a saved draft is restored. Restart Metro after changes to
the canonical harness imports or `metro.config.js` watch folders; these imports add no native module.

Account Settings includes JSON export through the iOS/Android share sheet and deliberate account
deletion for eligible accounts; web preview cannot verify the native file/share interaction.

After adding or updating native modules, rebuild the development client with `npm run ios` or
`npm run android` inside the target app directory (`../linear-mobile/apps/linear-learn/` or `../linear-mobile/apps/linear-erp/`); a Metro restart or Fast Refresh only updates JavaScript.
In particular, account export uses `expo-file-system` and `expo-sharing`, which must be compiled
into the installed native client before the file/share flow can be accepted on a device.

## Local database

```bash
docker run -d --name linear-pad-pg \
  -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:18
export DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable'
PLATFORM_ADMIN_EMAIL=admin@linearbits.com SEED_CONTENT=1 ./scripts/migrate-db.sh
```

The migration/seed command is idempotent. Put the same `DATABASE_URL` in `backend/.env`, where
`make start` reads it.
`scripts/migrate-db.sh` (`make db-migrate`) applies `backend/db/migrations`, which holds Pad's, Jobs' and the embedded Linear ERP's schema, with the Go engine the API runs at boot (it needs Go), then the seeds in `backend/db/seeds/`.
The Pad API boots the embedded ERP engine natively by default (`ERP_ENABLED=auto`) when the database holds the ERP tables, which every migrated database does; `RUN_MIGRATIONS=true` applies pending migrations, the ERP's included, at boot. Set `ERP_ENABLED=false` for Learn-only lean startup and `ERP_ENABLED=true` to require ERP boot. In `process-compose.workspace.yaml` and browser builds, `/` and `/erp` talk directly to the unified `pad-api` on `:8070` (`/api/v1/*`, `/api/platform/*`, and `ws://127.0.0.1:8070/api/v1/ws`) using the LinearBits session cookie.
See [DATABASE.md](DATABASE.md).

## Isolated completion audit

```bash
make learn-functional-audit
```

The functional audit requires Node `24.19.0`, npm, Go, Git, `uv`, the PostgreSQL
client commands, and the local audit utilities listed above. Both this audit and
`make pad-api-check` start a fresh native PostgreSQL 18 cluster when the server tools
are installed, with a PostgreSQL 18 container as a fallback. Set `LINEAR_TEST_POSTGRES_BIN`
to the PostgreSQL 18 binary directory for a custom installation. The audit records the exact
Pad and PadML commits, applies the migration tree and the
current seeds twice; starts isolated PadML, Hocuspocus, assets, Pad API, Learn, and runner checks;
health-waits services; and removes its processes, database, and protected temporary environment
files on exit. It claims the active audit ports and refuses to start if any are occupied or an audit
environment already exists, so the configured local database and accounts are never its test target.
The defaults are Learn `4321`, Pad API `8070`, Hocuspocus `1234`, PadML `8092`, and the catalog fixture `4390`. Animations ship inside Learn, so the audit does not start a separate animation CDN. A concurrent disposable stack may override them with
`LEARN_AUDIT_APP_PORT`, `LEARN_AUDIT_API_PORT`, `LEARN_AUDIT_HOCUSPOCUS_PORT`,
`LEARN_AUDIT_PADML_PORT` and `LEARN_AUDIT_CATALOG_PORT`. Every active
port must be a distinct canonical decimal value from 1024 through 65535.

Live Stripe, OAuth, email/SMS, storage, OpenAI, and voice delivery is outside this local command.
Those boundaries use isolated stubs and contract tests and must be reported separately from
live-provider proof.

The workflow lane opens all 26 registered admin modules and checks the Articles workbench and its
private studio routes.
It runs reversible, audited local mutations for the 12 modules with write APIs and restores
their active state; the compiled mail-template module proves
its registry and preview plus a rejected write without producing an audit row. Audit log and System
prove their read-only views and API data; People, Growth and YouTube Studio are also checked
read-only.
Docs proves handbook navigation, search, deep links, sources, and its owner-only gate. The comp lifecycle
runs only when mail delivery is unconfigured, and its revoked history stays solely in the disposable
database until teardown. PadML readiness and its deterministic codelang rules are checked directly;
the authenticated Pad APIs are checked for deterministic recommendations, the retired-echoes
response, and grounded similar-item results.

The browser workflow performs the advertised actions instead of counting route rendering as proof:
public sign-in/reset failures, a Free checkpoint answer, FSRS grade and Recall Dojo submission, and
a Pro code run from an account-synced draft, recorded debug trace, timed-assessment submit/read,
and parsed JSON download. CDP
network evidence is drained after each action and before browser shutdown; unexpected HTTP errors
and loading failures fail the lane. A same-audit-origin `net::ERR_ABORTED` request is recorded as an
expected cancellation, while the offline recovery probe allowlists only its deliberate
`net::ERR_INTERNET_DISCONNECTED` request.

The completion scope is the currently advertised Learn product. Default-off preview surfaces and
development-only labs remain unavailable and unadvertised; missing flag/configuration state must
keep them closed. Content that has no current renderer, including future music/audio material, is
not a claim of local product support.

## Daily change loop

1. Inspect the current branch and unrelated dirty work.
2. Make the smallest coherent change.
3. Run the focused test for the changed files.
4. Run typecheck or build only when the change crosses compilation or bundling boundaries.
5. Update the owning canonical document if behavior or operations changed.

Do not run the large release gate during ordinary iteration. Follow [TESTING.md](TESTING.md) and ask
before a large sweep.

## Troubleshooting

The [README](../README.md#troubleshooting) covers messages from `make community-dev`. This table covers
the other run modes and the sibling repositories.

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Workspace dependencies missing. Run make install first.` | `make dev` or `make start` ran before the install | Run `make install` |
| `make start` warns that `/api/*` routes are not mounted | The API started without a database | Set `DATABASE_URL` in `backend/.env`, stop the stack with Ctrl+C and run `make start` again. `make backend-restart` alone starts the API without collaboration |
| `Only one of ../linear-erp and ../linear-job is checked out.` | Make builds the API with both suites or with neither | Clone both beside this repository, or set `LINEARBITS_PROFILE=oss` |
| `Expected a valid linear-courses checkout at …` | A directory with that name exists but is not the course repository | Move it aside, or clone the repository there |
| A target asks for `../linear-private` | It is a maintainer target | Use the contributor targets in `make help` that are not marked `[maintainers]` |
| Placeholder images in the contributor stack | Catalog media is not in Git, so fixtures stand in | Nothing to fix. To work on artwork, use [`npm run assets:serve`](#standalone-contributor-setup) with `make dev` or `make start` |

`make learn-doctor` reports which local services and capabilities are missing.

## Environment files

Use gitignored local files such as `web/.env.local` and `backend/.env`. Start
from `.env.example` where provided. Never copy Railway production secrets into committed files or
documentation.

Outside production the pad API fills unset AI keys from one file per key in
`~/.config/linearbits/` (`openai-api-key`, `anthropic-api-key`, `gemini-api-key`,
`elevenlabs-api-key`; mode `600`, raw key only). A non-empty env value always wins. Set
`LINEARBITS_SECRETS_DIR` to use another directory, or `LINEARBITS_LOCAL_AI_KEYS=off` to start
without your keys. Boot logs the variable names it loaded, never the values.

The embedded ERP's assistant answers on the first provider whose key is set, in the order Gemini,
OpenAI, Claude. Set `AI_PROVIDER` to `anthropic`, `gemini` or `openai` to choose one; the server
refuses to start when the named provider has no key. `ANTHROPIC_MODEL` changes the Claude model
(default `claude-opus-5-5`). A request cannot move a deployment to another Claude model than the one
it is set to; list any further models it may name in `AI_ALLOWED_MODELS` (comma-separated).

The ERP's Assistant page (`/erp/assistant`, `POST /api/v1/ai/assistant`) always answers with Claude,
whatever `AI_PROVIDER` says, and is unavailable without `ANTHROPIC_API_KEY`. It reads the ERP through
the read-only functions listed in `../linear-erp/backend/internal/modules/ai/service/assistant_tools.go`, as the
signed-in user; add a lookup there and `TestAssistantLookupsMatchTheFunctionsTheyRun` checks it
against the function it names.

Two more ERP features need `ANTHROPIC_API_KEY` and say so on their pages when it is missing:

- **Reports in words** (`/erp/assistant/report`, `POST /api/v1/ai/report`): Claude writes a report
  specification and the dashboard function `runReport` checks and runs it as the signed-in user, so
  every figure comes from the database. The datasets a report can read are listed in
  `../linear-erp/backend/internal/modules/dashboard/service/report_catalog.go`; a field added there must be a
  real column, which `TestReports_OnPostgres` (integration) checks for every field.
- **Read a supplier bill** (`/erp/finance/read-bill`, `POST /api/v1/ai/bill`): the document is
  uploaded through `POST /api/v1/files`, read by Claude from the server's file storage, and its
  arithmetic is checked by the server. Saving creates a draft bill through the entity API; nothing
  is posted.

The workflow steps `ai-write-text`, `ai-classify-text` and `ai-extract-fields`
(`../linear-erp/backend/internal/modules/workflow/nodes/ai`) run on the default provider, whichever it is, and
count against the workspace's monthly AI budget like any other AI call.

The Claude features have live checks that call the real API (a question, a lookup, a report in
words and a generated PDF bill). They are behind the `live` build tag, so no ordinary test run
makes them, and each run spends tokens:

```bash
ANTHROPIC_API_KEY="$(cat ~/.config/linearbits/anthropic-api-key)" \
  go -C ../linear-erp/backend test -tags=live -run TestLive -v ./internal/modules/ai/service/
```

For trusted code execution, keep `CODE_RUNNER_URL`, `CODE_RUNNER_AUTH_TOKEN`, and the local-only
`RUNNER_SESSION_SECRET` in the protected runner state described in [code-run.md](code-run.md). Do
not expose those server values as `VITE_*` variables.

Set `SEED_TEST_USER_PASSWORD` in `backend/.env` so a non-production startup can create `test1@linearbits.com` through
`test20@linearbits.com`. Production boots refuse that variable. Those accounts are marked
`is_test` and email-activated in Postgres, so they can use authenticated local QA flows.
For Pro versus Free checks, assign the intended plan through the local admin billing API;
the shared seed password alone does not grant Pro access.
