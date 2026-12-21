# LinearBits web app

The React client for LinearBits: the learning app, the admin console, and the host shell that mounts
Linear Jobs and Linear ERP.

[Quick start](#quick-start) · [How it fits together](#how-it-fits-together) ·
[Commands](#commands) · [Configuration](#configuration) · [Add something](#add-something) ·
[Testing](#testing) · [Agent instructions](AGENTS.md)

This folder is the `web` npm workspace. It builds one single-page app with Vite, React, and TypeScript. It
also holds the production Node server that serves the build, proxies the API, and judges submitted code.
[PRODUCT.md](PRODUCT.md) lists the product surfaces and their names. [DESIGN.md](DESIGN.md) records the
visual rules.

## Quick start

You need Node.js 24.19.0 and npm. From the repository root:

```bash
make install   # fetches the course packs, then installs every npm workspace
make dev       # web app only
```

Open http://localhost:4321. If the port is taken, Vite stops instead of picking another one.

The app loads without an API, but sign-in, saved progress, and rooms need one. To run the API too:

```bash
make start     # web app, API on :8070, and collaboration relay
```

`make start` needs Go, and a Postgres database for anything beyond rooms. For a first checkout,
`make community-dev` installs everything and creates its own database. See
[Development](../docs/DEVELOPMENT.md#standalone-contributor-setup).

The dev server listens on `127.0.0.1` only. Set `VITE_LAN_DEV=1` to reach it from a phone on your network.

## How it fits together

```mermaid
flowchart LR
  browser["Browser"] --> app["web/src<br/>React app"]
  app -->|"/api, /ws, /collab"| api["Go API<br/>backend/"]
  app -->|"/catalog"| catalog["Catalog art and video"]
  app -->|"run code"| server["web/scripts/productionServer.mjs<br/>and judge"]
  server --> piston["Piston sandbox"]
  courses["Course packs"] --> app
  suites["Linear Jobs and Linear ERP<br/>sibling repositories"] -->|"mounted at /jobs and /erp"| app
```

In development, Vite serves the app and a proxy handles code runs. In production, one Node server serves
the built files, forwards API traffic, and runs the judge.

### Source layers

Imports go one way: a layer may import only from the layers below it. `npm --prefix web run
check:boundaries` and ESLint both enforce the list in
[`scripts/lib/layers.mjs`](scripts/lib/layers.mjs).

| Path | Contents |
| --- | --- |
| `src/surfaces/` | Product features grouped by domain, such as `learning/learn` and `platform/admin` ([README](src/surfaces/README.md)) |
| `src/modules/` | Drop-in platform modules. Each folder is isolated from the others |
| `src/shell/` | Navigation, routing, providers, and page chrome ([README](src/shell/README.md)) |
| `src/plugins/` | Problem-specific animations, harnesses, and example inputs ([README](src/plugins/README.md)) |
| `src/platform/` | HTTP clients, queries, and the session ([query README](src/platform/api/query/README.md)) |
| `src/store/` | Client state and saved learner records ([README](src/store/README.md)) |
| `src/content/` | Catalog, lessons, and access rules |
| `src/core/`, `src/domain/` | Plugin and canvas registries, and pure learning logic |
| `src/components/`, `src/effects/`, `src/hooks/`, `src/lib/` | Shared UI, visual effects, React bindings, and utilities |

Other folders:

| Path | Contents |
| --- | --- |
| `content/` | Authored articles and room releases |
| `docs/` | Problem catalog lists and guides ([README](docs/problem-catalog/README.md)) |
| `public/` | Static public files, such as icons and committed art |
| `scripts/` | Generators, gates, scaffolds, and the production server ([README](scripts/README.md)) |
| `server/judge/` | Code judge used by the production server |
| `test/`, `test-fixtures/` | Shared test setup and fixtures |

Shared primitives live in [`@linearbits/design`](../packages/design/README.md), not in this folder.

### Sibling suites

Linear Jobs (`/jobs`), Linear ERP (`/erp`), and Memory Language are separate repositories. When a checkout
sits beside this one, Vite links its source through an alias such as `@jobs` or `@erp`. When it does not,
the build uses typed stubs, and the rest of the app still works.
[Mounting a sibling suite](src/surfaces/README.md#mounting-a-sibling-suite) has the details.

## Commands

Run these from the repository root with `npm --prefix web run <script>`.

| Script | Use |
| --- | --- |
| `dev` | Vite dev server on port 4321. `make dev` also frees the port first |
| `typecheck` | TypeScript for the app and its scripts |
| `build`, `preview` | Production build, then a local preview of it |
| `test` | Unit tests, server tests, and the orphan check |
| `check:boundaries` | Layers, slice cycles, file size, boot imports, module isolation, and server state |
| `check:design` | Tokens, typography, and dead CSS |
| `check:lint` | ESLint |
| `check:content` | Lesson and article content |
| `check:generated` | Fails if a committed generated file is out of date |
| `check:all` | Every static gate |
| `check:release` | The full release check, including the build and budgets |

`typecheck` and `build` set an 8 GB Node heap. Close other heavy processes if your machine has 16 GB or
less.

Files under `_generated/` folders come from scripts. Run the matching `build-*` or `export-*` script
instead of editing them. [Generated inputs](../docs/BUILD.md#generated-inputs) lists each one.

## Configuration

Copy [`.env.example`](.env.example) to `.env.local` and set only what you need. Values that start with
`VITE_` are built into the public bundle, so never put a secret in one.

| Variable | Purpose |
| --- | --- |
| `VITE_API_SERVER_URL` | API origin. Unset uses port 8070 on the page's host. `/` uses the same origin through the proxy |
| `PAD_API_DEV_UPSTREAM` | Where the dev proxy sends API requests. The default is `http://127.0.0.1:8070` |
| `VITE_HOCUSPOCUS_URL` | Collaboration relay address. `make start` sets it |
| `VITE_ASSETS_URL` | Catalog art origin. Use it to author unpublished art |
| `VITE_LOCAL_CODE_RUNNER` | Runs code in the macOS sandbox during development |
| `CODE_RUNNER_URL` | Remote Piston sandbox for code runs ([Code runs](../docs/code-run.md)) |
| `CODE_RUNNER_DISABLED` | Turns remote judging off |
| `VITE_PUBLIC_APP_URL` | Public origin for links, the sitemap, and previews |
| `VITE_PUBLIC_OPERATOR` | Name, logo, and contact details for a self-hosted instance |
| `VITE_BUILD_ID` | Revision reported by `/readyz` |

Production settings are in [Deployment](../docs/DEPLOYMENT.md#self-hosted-production).

## Add something

Each scaffold writes the starting files. Add `--dry-run` to see what it would write.

| To add | Command |
| --- | --- |
| A practice problem | `npm --prefix web run new-problem -- <id> "Title"` |
| A canvas panel | `npm --prefix web run new-panel -- <id> "Title"` |
| An article | `npm --prefix web run new-article -- <series> <slug> "Title"` |
| A visual effect | `npm --prefix web run new-effect -- <id> "Title"` |
| A platform module | `npm --prefix web run new-extension -- <id> "Title"`. `--backend` adds a paired Go module |
| An add-on for a module | `npm --prefix web run new-addon -- <addon-id> --target <module-id>` |

[Extending LinearBits](../docs/EXTENDING.md) explains each path, including new pages and
[3D memory rooms](../docs/EXTENDING.md#drop-in-3d-memory-rooms).

## Testing

Run one test file while you work:

```bash
npm exec --workspace web -- vitest run src/surfaces/learning/rooms-studio/rooms.test.ts
```

The ERP and Jobs clients have their own configurations: `npm --prefix web run test:erp` and `test:jobs`.
[Testing](../docs/TESTING.md) covers every lane, the browser smoke checks, and release evidence.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Workspace dependencies missing.` | Run `make install` |
| Vite reports that port 4321 is in use | Use `make dev`, which frees the port, or stop the other server |
| A course or `@linearbits/course-*` import does not resolve | Run `make install` again. It fetches `../linear-courses` and `../linear-encyclopedia` |
| Sign-in or saved progress does not work | Start the API with `make backend`, or check `VITE_API_SERVER_URL` |
| `check:generated` fails | Run the generator that the message names, then commit its output |
| `/jobs` or `/erp` shows an unavailable page | Check out the sibling repository beside this one, then restart Vite |

## License

The [web license map](LICENSE-MAP.md) and the [repository license map](../LICENSE-MAP.md) apply. The client
application uses [BUSL-1.1](../LICENSE). Designated collaboration and interview paths use the
[Canvas license](../LICENSE-CANVAS.md).

Read [CONTRIBUTING.md](../CONTRIBUTING.md) before you open a pull request.
