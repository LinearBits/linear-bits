# ![LinearBits](docs/showcase/cover.svg)

LinearBits is a platform for learning algorithms and preparing for coding interviews. You study a pattern as an illustrated scene, trace it step by step, then write the code from memory. This repository holds the web app, the Go API and the packages you use to extend them.

[**Explore the gallery**](https://linearbits.com/learn/problems) · [Features](#features) · [Run locally](#start-here) · [How it works](#how-it-works) · [Documentation](#documentation) · [First contribution](#first-contribution)

[![License: BUSL-1.1](https://img.shields.io/badge/license-BUSL--1.1-3ecf8e)](LICENSE) [![Node.js 24.19.0](https://img.shields.io/badge/node-24.19.0-3ecf8e)](.nvmrc) [![Go 1.26.11](https://img.shields.io/badge/go-1.26.11-3ecf8e)](backend/go.mod)

<a href="https://linearbits.com/learn/problems">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/showcase/narrow.png">
    <img src="docs/showcase/problems.png" alt="The LinearBits memory gallery showing the Two Sum room, its array pattern and the entrance to the scene" width="100%">
  </picture>
</a>

**Learn an algorithm, then explain it to someone else.** Open Two Sum in the memory gallery, find the pair that adds up to the target and try the same idea in code.

Solving a problem once does not mean you can solve it again a month later. LinearBits links each problem to a picture, an animation, a quiz and a review schedule, so you practice recalling the idea and not only reading it. The hosted version runs at [linearbits.com](https://linearbits.com). You can also run it on your own computer, add courses and modules, or connect the optional ERP and Jobs suites.

## Where to go first

| You want to | Go to |
| --- | --- |
| Learn algorithms | [linearbits.com/learn](https://linearbits.com/learn), with no setup. Course texts are also at [courses.linearbits.com](https://courses.linearbits.com/) |
| Change this code | [Start here](#start-here), then [First contribution](#first-contribution) |
| Host your own copy | [Host it yourself](#host-it-yourself). Read the [license terms](#contributing-and-license) first |
| Add a course, panel, page or module | [Extending LinearBits](docs/EXTENDING.md) and the [SDK](packages/sdk/README.md) |
| Connect an AI assistant to your account | [LinearBits MCP](https://github.com/LinearBits/linear-mcp) |

## Features

- <img src="docs/showcase/book.svg" width="22" height="22" alt=""> **Study visually.** Explore courses, illustrated problems and spaced review in [Learn](https://linearbits.com/learn/map).
- <img src="docs/showcase/play.svg" width="22" height="22" alt=""> **Trace a solution.** Step through an [animation](packages/anim-animations/README.md), try a [scratch](web/src/surfaces/learning/learn/scratch/README.md) puzzle or practice a pattern in the Dojo.
- <img src="docs/showcase/board.svg" width="22" height="22" alt=""> **Work together.** Draw a solution on a shared [canvas](web/src/surfaces/collaboration/canvas/README.md) or run a [mock interview](web/src/surfaces/career/interview/README.md).
- <img src="docs/showcase/code.svg" width="22" height="22" alt=""> **Build on the platform.** Add a lesson, panel or module through the [extension SDK](docs/EXTENDING.md).

<a href="docs/showcase/workflow.svg">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/showcase/steps.svg">
    <img src="docs/showcase/workflow.svg" alt="Learn a pattern → Trace the code → Practice together" width="100%">
  </picture>
</a>

<details>
<summary><strong>Learning, recall and practice</strong></summary>

- Start with a diagnostic, pick a course on the [map](web/src/surfaces/learning/learn/map/README.md) and move between notebooks, practice problems, quizzes and checkpoints.
- Use Memory House, memory rooms, the [visual alphabet](web/src/surfaces/learning/learn/memory-alphabet/README.md), mind maps and the Memory Language reader to recall a pattern.
- Compare technologies in the encyclopedia. Save notes and marks, revisit submissions and track [learning progress](web/src/surfaces/learning/learn/analytics/README.md) and certifications.
- Practice in Coding Studio, the problem arcade and Dojo games. JavaScript runs in your browser. Go, Python, Java and TypeScript need a [code runner](docs/code-run.md).

</details>

<details>
<summary><strong>Collaboration, authoring and administration</strong></summary>

- Share real-time boards, interview canvases and collaborative documents. The Go API includes a collaboration relay.
- Write articles in [Articles Studio](web/src/surfaces/learning/article-studio/README.md), build scenes in [3D Rooms Studio](web/src/surfaces/learning/rooms-studio/README.md) and develop trace animations. Authoring tools have role and environment requirements.
- Use the [admin console](docs/ADMIN-CONSOLE.md) to manage access and the [feature flags](docs/FEATURE-FLAGS.md) to control availability.
- Extend the Go API, build React modules and share types through the SDK. The [module guide](docs/MODULES.md) maps each area to its source.

</details>

<details>
<summary><strong>Optional suites and companion projects</strong></summary>

- [Jobs](https://github.com/LinearBits/linear-job) adds search, résumés, applications, interview tracking and employer tools.
- [ERP](https://github.com/LinearBits/linear-erp) adds sales, operations, accounting, workforce and automation modules.
- [Chrome extensions](https://github.com/LinearBits/linear-browser-extension) bring annotations, job tracking and practice cues into the browser. Each suite has its own setup and terms.

</details>

<details>
<summary><strong>See the course map</strong></summary>

The [Algorithms course map](https://linearbits.com/learn/map/algorithms) groups lessons, labs and practice by topic.

![The Algorithms course map groups lessons, labs and practice by topic.](docs/showcase/atlas.png)

</details>

## Start here

You need:

- Node.js `24.19.0` exactly, with npm. The version is in [`.nvmrc`](.nvmrc), so `nvm install && nvm use` picks it up.
- Go `1.26.11` or newer.
- Docker with Compose v2, running. It hosts the PostgreSQL 18 database.
- Git, Make, Python 3, OpenSSL, `curl` and `lsof`.

Then run:

```bash
git clone https://github.com/LinearBits/linear-bits.git
cd linear-bits
make community-dev
```

The first run downloads the course and encyclopedia repositories beside this directory, installs the packages, builds the API, and creates and fills the database. When everything answers, the terminal shows:

```text
Learn: http://127.0.0.1:4431
Pad API: http://127.0.0.1:8170
Local admin: community-admin@localhost.example
Password file: <your checkout>/.local/community/admin-password
Press Ctrl+C to stop. PostgreSQL data is retained.
```

Open the Learn address and sign in as the local admin with the password in that file. No external account or API key is needed. Remote code execution, billing, mail and social sign-in are off, and local fixtures stand in for artwork that is not in Git.

To check the running stack, use a second terminal:

```bash
node scripts/community-smoke.mjs
```

### Choose how to run it

| Command | What starts | Address | Use it for |
| --- | --- | --- | --- |
| `make community-dev` | Web app, API and a private PostgreSQL container | http://127.0.0.1:4431 | First run and most contributions |
| `make dev` | Web app only | http://localhost:4321 | Interface work without an account or saved data |
| `make start` | Web app and API with live collaboration | http://localhost:4321, API on port 8070 | Daily full-stack work with your own database |

`make dev` and `make start` need `make install` first, and they stop whatever already uses their ports. `make start` also needs a PostgreSQL 18 database and its `DATABASE_URL` in `backend/.env`; see [local database](docs/DEVELOPMENT.md#local-database). [Development](docs/DEVELOPMENT.md#choose-a-run-mode) lists every port and mode.

### Host it yourself

One script runs the whole platform on one machine with Docker. It builds the image from this repository and six siblings, so clone those beside it first, as described in [One machine with Docker](docs/DEPLOYMENT.md#one-machine-with-docker). Then run:

```bash
scripts/self-host/self-host.sh init owner@example.com
scripts/self-host/self-host.sh up
```

`init` writes the settings and generated keys to `~/linearbits/.env`. Back that file up: encrypted data cannot be read without it. `up` prints `LinearBits answers at http://localhost:8080` when the app is ready. Sign in with the owner email and the `PLATFORM_ADMIN_PASSWORD` in that file, then change the password. The [license](#contributing-and-license) limits production use, so check it before you serve other people.

## How it works

```mermaid
flowchart LR
  browser["Browser<br/>React app"]
  hub["Web server<br/>web/scripts/productionServer.mjs"]
  api["Go API<br/>backend/"]
  relay["Collaboration relay<br/>linear-services/hocuspocus"]
  db[("PostgreSQL 18")]
  runner["Piston sandbox<br/>optional"]
  ml["Python gateway<br/>ml/, optional"]
  art["Artwork host<br/>/catalog"]
  suites["ERP and Jobs<br/>optional Go modules"]
  packs["Course packs and encyclopedia<br/>sibling repositories"]

  browser -->|"pages and /api"| hub
  browser <-->|"live documents, /collab"| hub
  hub --> api
  hub -->|"code runs and judging"| runner
  hub --> art
  api --> db
  api --> relay
  relay --> db
  api --> ml
  suites -. "compiled in" .-> api
  packs -. "bundled at build time" .-> hub
  packs -. "catalog seed" .-> api
```

In production one container, built from the root [`Dockerfile`](Dockerfile), runs all of this except the database, the sandbox, the Python gateway and the artwork host. A Node.js web server serves the React app, forwards `/api` and `/collab` to the Go API it supervises, and sends code to the sandbox. The API owns accounts, progress, content, billing and permissions, and it applies database migrations when it starts. In development, Vite takes the place of the web server.

Lessons and problems start as TypeScript in [`web/src/content/`](web/src/content) and in the course packs. Generators turn them into a browser bundle and a database seed, so the API can decide who may read each item. Features plug in through one contract, [`@linearbits/sdk`](packages/sdk/README.md): a module folder is discovered at build time and gets its pages, navigation, commands and settings without edits to the core. [Architecture](docs/ARCHITECTURE.md) explains the boundaries.

## Commands

| Command | What it does |
| --- | --- |
| `make help` | List every target. Those marked `[maintainers]` need private tooling |
| `make install` | Fetch the course repositories if missing and install the npm workspace |
| `make backend` | Run the API alone on port 8070. `make backend-stop` ends it |
| `make db-migrate` | Migrate and seed the database in `DATABASE_URL`. Set `SEED_CONTENT=1` to load the lessons too |
| `make typecheck` | Type-check the web app |
| `make build` | Build the web app for production |
| `make learn-doctor` | Report which local services and capabilities are ready |
| `npm --prefix web run new-extension -- <id>` | Scaffold a platform module |
| `npm run new-migration -- <name>` | Scaffold a database migration |
| `npm run contributor:check` | Run the checks that match your changed files |

## Configuration

The contributor stack needs no configuration. These variables change the parts people adjust most:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PAD_DEV_WEB_PORT`, `PAD_DEV_API_PORT`, `PAD_DEV_CATALOG_PORT` | `4431`, `8170`, `4490` | Ports for `make community-dev` |
| `PAD_DEV_DATABASE_URL` | A Compose container | Use your own loopback PostgreSQL 18 database |
| `PAD_DEV_ADMIN_EMAIL` | `community-admin@localhost.example` | Local owner. Set it before the first start |
| `PAD_DEV_SKIP_INSTALL` | `0` | Set to `1` to reuse installed packages |
| `LINEARBITS_PROFILE` | Detected | For the Make build and test targets: `full` includes ERP and Jobs in the API, `oss` leaves them out |
| `DATABASE_URL` | None | PostgreSQL connection for the API, in `backend/.env` |
| `ERP_ENABLED` | `auto` | `false` starts the API without the embedded ERP |
| `CODE_RUNNER_URL` | None | Sandbox for Go, Python, Java and TypeScript |

Every other setting is documented in [`backend/.env.example`](backend/.env.example) and [`web/.env.example`](web/.env.example). Production requirements are in [Deployment](docs/DEPLOYMENT.md#self-hosted-production). Keep secrets in ignored `.env` files.

## Repository layout

| Path | What it holds |
| --- | --- |
| [`web/`](web/README.md) | React and Vite app: `src/shell/` (navigation and layout), `src/surfaces/` (product areas), `src/modules/` (drop-in modules), and the production web server |
| [`backend/`](backend/README.md) | Go API: `internal/domains/` (features), `shared/` (contracts and extension kit), `db/` (migrations, seeds and queries) |
| [`packages/`](packages) | Shared libraries: the [SDK](packages/sdk/README.md), design system, animation runtime and catalog, realtime, editors, 3D rooms and tooling |
| [`extensions/`](extensions) | Modules built only on the SDK: `animation-hub`, `course-workbench` and `study-journal` |
| [`ml/`](ml/README.md) | Python workspace: a FastAPI gateway in `ml/services/gateway/` over the `hub`, `news`, `pad`, `resume` and `voice` services |
| [`linear-services/`](linear-services) | Collaboration relay, [Piston sandbox](linear-services/piston/README.md), Cloudflare Workers and database backups |
| [`scripts/`](scripts/README.md) | Development, database, release, self-hosting and workspace tools |
| [`docs/`](docs/README.md) | Engineering guides. `docs-site/` publishes them |

## Ecosystem

These repositories sit beside this one when you check them out. Keep the default directory names, because the builds look for them there. `make community-dev` fetches the first two; the rest are optional.

| Repository | What it adds |
| --- | --- |
| [linear-courses](https://github.com/LinearBits/linear-courses) | Course packs for algorithms, data structures, system design, Go, Java, mathematics and Python |
| [linear-encyclopedia](https://github.com/LinearBits/linear-encyclopedia) | Technology guides, comparisons and roadmaps. [Browse it](https://encyclopedia.linearbits.com/) |
| [linear-memory-language](https://github.com/LinearBits/linear-memory-language) | The visual language behind the memory rooms, the artwork catalog and [Big O City](https://city.linearbits.com/) |
| [linear-runtime](https://github.com/LinearBits/linear-runtime) | The animation runtime as a standalone npm package. [Try the demo](https://runtime.linearbits.com/) |
| [linear-mcp](https://github.com/LinearBits/linear-mcp) | Connects Claude, ChatGPT, Cursor and other assistants to your LinearBits account |
| [linear-browser-extension](https://github.com/LinearBits/linear-browser-extension) | Chrome extensions for recording, job tracking and practice, plus a self-hosted application worker. [Download](https://github.com/LinearBits/linear-browser-extension/releases/latest) |
| [linear-erp](https://github.com/LinearBits/linear-erp) | Sales, inventory, finance and people modules at `/erp`. [License details](https://github.com/LinearBits/linear-erp/blob/main/LICENSE-MAP.md) |
| [linear-job](https://github.com/LinearBits/linear-job) | Job search and hiring tools at `/jobs`. [License details](https://github.com/LinearBits/linear-job/blob/main/LICENSE-MAP.md) |

ERP and Jobs are compiled into the API when both are checked out. Without them, Learn runs with built-in placeholders.

## Documentation

The [documentation index](docs/README.md) says which document owns each subject.

| If you are | Read |
| --- | --- |
| Contributing code | [Development](docs/DEVELOPMENT.md) · [Testing](docs/TESTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Module map](docs/MODULES.md) · [Build](docs/BUILD.md) |
| Building an extension or course | [Extending](docs/EXTENDING.md) · [SDK reference](packages/sdk/README.md) · [Feature flags](docs/FEATURE-FLAGS.md) |
| Writing content | [Articles](web/content/articles/AUTHORING.md) · [Problem catalog](web/docs/problem-catalog/README.md) · [Content QA](docs/RUNBOOK-CONTENT-QA.md) · [Brand assets](docs/brand/README.md) |
| Hosting it | [Deployment](docs/DEPLOYMENT.md) · [Database](docs/DATABASE.md) · [Code runner](docs/code-run.md) · [Shop install](docs/SHOP-INSTALL.md) |
| Operating it | [Admin console](docs/ADMIN-CONSOLE.md) · [Billing engine](docs/BILLING-ENGINE.md) · [Database restore](docs/RUNBOOK-DB-RESTORE.md) · [ERP incidents](docs/RUNBOOK-ERP-INCIDENTS.md) · [Encryption key rotation](docs/SECRETS_ENCRYPTION_KEY_ROTATION.md) · [PostHog](docs/POSTHOG-OPERATIONS.md) |
| Releasing it | [Release checklist](docs/RELEASE_CHECKLIST.md) · [CI-built image](docs/DEPLOYMENT.md#ci-built-release-image) |
| An AI coding agent | [Agent contract](AGENTS.md) |

## Testing

Run the smallest check that proves your change:

```bash
npm exec --workspace web -- vitest run src/path/to/file.test.tsx   # one web test file
npm run contributor:check                                          # checks for the files you changed
npm run check:docs                                                 # Markdown links and paths
make test                                                          # the web test suite
```

`make check` is the full release gate and takes much longer. [Testing](docs/TESTING.md) explains which checks fit which change.

## Troubleshooting

| Message or symptom | Cause | Fix |
| --- | --- | --- |
| `Activate Node 24.19.0 with your version manager.` | Another Node.js version is active | Run `nvm install && nvm use`, or the same steps in your version manager |
| `Install Docker or set PAD_DEV_DATABASE_URL.` | There is no Docker command and no database to use | Install Docker, or point the variable at a dedicated local PostgreSQL 18 database |
| `Port 4431 is in use.` | Another program has the port | Start with another one, such as `PAD_DEV_WEB_PORT=4432 make community-dev` |
| `Another instance is running in this checkout.` | The stack is already running, or was killed before it could clean up | Stop the other one. If none is running, remove the empty `.local/community/running` directory |
| `Service did not become ready. See …` | A service failed while starting | Read the log it names in `.local/community/` |
| Run is unavailable for Go, Python, Java or TypeScript | The contributor stack has no sandbox | Use JavaScript, or [set up a runner](docs/code-run.md#local-development) |

[Development](docs/DEVELOPMENT.md#troubleshooting) covers `make start` and workspace errors. If you are still stuck, see [Support](SUPPORT.md).

## First contribution

Try the **Two Sum** puzzle in [My Learning](https://linearbits.com/learn). If a clue gives away the solution, improve the wording in [the puzzle list](web/src/surfaces/learning/learn/dashboard/arcade/arcadeContent.ts) and check the [arcade tests](web/src/surfaces/learning/learn/dashboard/arcade/LearnArcade.test.tsx). For a documentation change, run `npm run check:docs` from the repository root.

[Contributing](CONTRIBUTING.md) covers the workflow and review. [Open an issue](https://github.com/LinearBits/linear-bits/issues/new/choose) to report a problem or propose a change.

## Contributing and license

See [Contributing](CONTRIBUTING.md) for development and review, [Support](SUPPORT.md) for questions, the [Code of conduct](CODE_OF_CONDUCT.md) for participation standards, and [Security](SECURITY.md) for private vulnerability reports. Contributions are accepted under the [Contributor Assignment Agreement](CLA.md). Check the [license map](LICENSE-MAP.md) before running a combined build.

The [Business Source License 1.1](LICENSE) (`BUSL-1.1`) covers the [designated application code](LICENSE-MAP.md#application-code). It permits copying, modification, redistribution and non-production use. The production grant covers personal, noncommercial study and closed, no-fee courses at nonprofit educational institutions for their students and teaching staff. For other production uses, including a competing hosted service, you need [separate permission](COMMERCIAL-LICENSE.md) unless you already hold the necessary rights.

Each covered version becomes available under [GNU AGPL version 3 only](LICENSE-AGPL) on December 15, 2030 or the fourth anniversary of its first public BSL distribution, whichever comes first. Until then the covered code is source available. [Canvas](LICENSE-CANVAS.md), separate packages, content, artwork, [marks](TRADEMARKS.md) and [third-party materials](ATTRIBUTIONS.md) have their own terms. [Earlier grants](LICENSE-MAP.md#earlier-grants) remain in effect.

The SDK and the other MIT packages keep their [package licenses](LICENSE-MAP.md#software-content-and-other-materials). See [lessons and artwork](LICENSE-CONTENT.md), [notices](NOTICE) and the [source release checklist](docs/RELEASE_CHECKLIST.md#source-releases).

Created by **Ahmed Abdelmaaboud**.
