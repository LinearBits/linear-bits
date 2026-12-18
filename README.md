# ![LinearBits](docs/showcase/cover.svg)

**Learn an algorithm, then explain it to someone else.** Open Two Sum in the memory gallery, find the pair that adds up to the target and try the same idea in code.

[**Explore the gallery**](https://linearbits.com/learn/problems) · [Features](#features) · [First contribution](#first-contribution) · [Run locally](#start-here)

<a href="https://linearbits.com/learn/problems">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/showcase/narrow.png">
    <img src="docs/showcase/problems.png" alt="The LinearBits memory gallery showing the Two Sum room, its array pattern and the entrance to the scene" width="100%">
  </picture>
</a>

## Features

- <img src="docs/showcase/book.svg" width="22" height="22" alt=""> **Study visually.** Explore courses, illustrated problems and spaced review in [Learn](https://linearbits.com/learn/map).
- <img src="docs/showcase/play.svg" width="22" height="22" alt=""> **Trace a solution.** Step through an animation, try a scratch puzzle or practice a pattern in the Dojo.
- <img src="docs/showcase/board.svg" width="22" height="22" alt=""> **Work together.** Draw a solution on a shared board or run a mock interview on the canvas.
- <img src="docs/showcase/code.svg" width="22" height="22" alt=""> **Build on the platform.** Add a lesson, panel or module through the [extension SDK](docs/EXTENDING.md).

<a href="docs/showcase/workflow.svg">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/showcase/steps.svg">
    <img src="docs/showcase/workflow.svg" alt="Learn a pattern → Trace the code → Practice together" width="100%">
  </picture>
</a>

<details>
<summary><strong>Learning, recall and practice</strong></summary>

- Start with a diagnostic, pick a course on the map and move between notebooks, practice problems, quizzes and checkpoints.
- Use Memory House, memory rooms, the visual alphabet, mind maps and the Memory Language reader to recall a pattern.
- Compare technologies in the encyclopedia. Save notes and marks, revisit submissions and track learning progress and certifications.
- Practice in Coding Studio, the problem arcade and Dojo games. Use the local scratch area for experiments. Code execution depends on the [runner configuration](docs/code-run.md).

</details>

<details>
<summary><strong>Collaboration, authoring and administration</strong></summary>

- Share real-time boards, interview canvases and collaborative documents. The Go API includes a collaboration relay.
- Write articles, build scenes in 3D Rooms Studio and develop trace animations. Authoring tools have role and environment requirements.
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

## First contribution

Try the **Two Sum** puzzle in [My Learning](https://linearbits.com/learn). If a clue gives away the solution, improve the wording in [the puzzle list](web/src/surfaces/learning/learn/dashboard/arcade/arcadeContent.ts) and check the [arcade tests](web/src/surfaces/learning/learn/dashboard/arcade/LearnArcade.test.tsx). For a documentation change, run the check below from the repository root.

```sh
npm run check:docs
```

[Contributing](CONTRIBUTING.md) · [Open an issue](https://github.com/LinearBits/linear-bits/issues/new/choose) · [Support](SUPPORT.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [License map](LICENSE-MAP.md)

<details>
<summary><strong>Setup help</strong></summary>

If the app opens without a suite, check which sibling repositories are installed. For the standalone stack, use the address printed by the launcher and the [local access instructions](docs/DEVELOPMENT.md#standalone-contributor-setup).

</details>

Created by **Ahmed Abdelmaaboud**. The application is [source available under BSL 1.1](#contributing-and-license). Check the [license map](LICENSE-MAP.md) before running a combined build.

## Start here

```bash
git clone https://github.com/LinearBits/linear-bits.git
cd linear-bits
make community-dev
```

With Docker Compose, Node, and Go installed, this starts a standalone development stack at http://127.0.0.1:4431 using its own PostgreSQL database and local catalog fixtures. See the [standalone setup](docs/DEVELOPMENT.md#standalone-contributor-setup) for requirements, local admin access, and ports.

The launcher downloads the course and encyclopedia repositories beside this directory. For a manual install, run `node scripts/release/prepare-courses.mjs` first. Keep the default repository directory names when cloning sibling repositories.

For local development with the workspace installed, run

```bash
make install
make dev          # Learn at http://localhost:4321
make start        # Learn + Pad API + Hocuspocus
```

Node.js `24.19.0` and PostgreSQL 18 are required; the isolated Learn functional
audit also pins PostgreSQL 18. The full workspace uses Go, Docker, and `uv`; see
[Development](docs/DEVELOPMENT.md) for the exact setup.

## Public ecosystem

Explore the public [course catalog](https://courses.linearbits.com/), [encyclopedia](https://encyclopedia.linearbits.com/), [Big O City](https://city.linearbits.com/) and [runtime demo](https://runtime.linearbits.com/). GitHub hosts the [browser downloads](https://github.com/LinearBits/linear-browser-extension/releases/latest).

## Canonical documentation

| Document | Purpose |
| --- | --- |
| [Agent instructions](AGENTS.md) | Rules every coding agent must follow |
| [Documentation index](docs/README.md) | Authoritative docs and ownership |
| [Architecture](docs/ARCHITECTURE.md) | Repositories, services, boundaries, and data flow |
| [Development](docs/DEVELOPMENT.md) | Local installation and daily workflows |
| [Extending](docs/EXTENDING.md) | Drop-in extension guides and scaffolding CLIs |
| [Testing](docs/TESTING.md) | Focused, package, release, and live verification |
| [Build](docs/BUILD.md) | Production artifacts and generated inputs |
| [Database](docs/DATABASE.md) | PostgreSQL migrations, seeds, and restore links |
| [Deployment](docs/DEPLOYMENT.md) | Self-hosted configuration and the reference Railway setup |
| [Release checklist](docs/RELEASE_CHECKLIST.md) | Customer-readiness evidence required for a release |

## Repository map

| Path | Owner |
| --- | --- |
| `web/` | Main React/Vite application (`src/shell/` host chrome, `src/surfaces/` product verticals, `src/modules/` drop-in SDK modules) and trusted judge proxy |
| `packages/` | In-tree shared libraries (`design`, `shared`, `realtime`, `sdk`, `block-editor`, `code-puzzle`, `draft-editor`, `rooms-3d`, `typealong`, `recording-tools`, `credentials-contracts`, `arch-tools`, `anim-*`) |
| `extensions/` | Workspace extension modules (`animation-hub`, `course-workbench`, `study-journal`) built on `@linearbits/sdk` |
| `../linear-browser-extension/` | Chrome MV3 browser extensions (`creators`, `job-companion`, `leetcode`) in the sibling `linear-browser-extension` repository (AGPL-3.0-or-later) |
| `../linear-courses/` | Course packs (`algorithms`, `data-structures`, `design`, `go`, `java`, `math`, `python`) in the sibling [`LinearBits/linear-courses`](https://github.com/LinearBits/linear-courses) repository built on `@linearbits/sdk` |
| `../linear-encyclopedia/` | Tech Encyclopedia (`@linearbits/encyclopedia`) in the sibling [`LinearBits/linear-encyclopedia`](https://github.com/LinearBits/linear-encyclopedia) repository |
| `../linear-job/` | Linear Jobs sibling repository (`github.com/LinearBits/linear-job`, `@jobs/*`, `@jobs-platform/*`), with [licensing details](https://github.com/LinearBits/linear-job/blob/main/LICENSE-MAP.md), injected via `-tags jobs_embedded` (`!no_jobs`) |
| `../linear-memory-language/` | The Memory Language: grammar, book, room specs, Designed-Asset catalog, authoring art, and Big O City, in the [Memory Language repository](https://github.com/LinearBits/linear-memory-language). Learn's generators read it and commit their outputs here |
| `../linear-mobile/` | Unified Expo client for iOS and Android (Learn + ERP), in the `linear-mobile` repository inside `linearbits/` (own lockfile, outside core source export) |
| `../linear-erp/` | Enterprise/ERP sibling repository (`github.com/LinearBits/linear-erp`, `@erp/*`, and ERP ML), with [licensing details](https://github.com/LinearBits/linear-erp/blob/main/LICENSE-MAP.md), injected via `-tags erp_embedded` (`!no_erp`) |
| `ml/` | Unified Python workspace (`services/gateway/` FastAPI gateway over `linearml-{pad,news,resume,voice,hub}`) |
| `linear-services/hocuspocus/` | Yjs collaboration service (embedded in `linearbits-app` at `/collab`) |
| `linear-services/workers/` | Cloudflare Workers (`assets-cdn`, redirects) |
| `linear-services/lib/` | Shared Worker code: forward-fetch core and `wrangler.toml` readers |
| `linear-services/piston/` | Privileged runner contract and Linode tooling |
| `backend/` | Modular Go API (`internal/domains/*`, `shared/` incl. `shared/extkit`, `db/` canonical migrations, seeds, sqlc queries) |
| `scripts/` | Multi-repo workspace sync/verify (`scripts/workspace/`), database, asset, release, and unified single-environment Railway deploy scripts |

Standalone Learn uses local catalog fixtures and runs without ERP, Jobs, or private deployment tooling. See [Architecture](docs/ARCHITECTURE.md#product-boundary) before starting those optional workspace targets.

## Common commands

```bash
make help             # all supported commands
make dev              # Learn only
make start            # local Learn stack
make test             # Learn tests
make build            # production Learn build
make learn-doctor     # report local service and runner readiness
make learn-functional-audit # isolated PostgreSQL 18 completion audit
make db-migrate       # migrate and seed DATABASE_URL
make check            # large release gate; ask before running
make ship             # maintainers only: deploy to the reference Railway environment
```

## Contributing and license

See [Contributing](CONTRIBUTING.md) for development and review, and [Security](SECURITY.md) for private vulnerability reports. Contributions are accepted under the [Contributor Assignment Agreement](CLA.md).

The [Business Source License 1.1](LICENSE) (`BUSL-1.1`) covers the [designated application code](LICENSE-MAP.md#application-code). It permits copying, modification, redistribution and non-production use. The production grant covers personal, noncommercial study and closed, no-fee courses at nonprofit educational institutions for their students and teaching staff. For other production uses, including a competing hosted service, you need [separate permission](COMMERCIAL-LICENSE.md) unless you already hold the necessary rights.

Each covered version becomes available under [GNU AGPL version 3 only](LICENSE-AGPL) on December 15, 2030 or the fourth anniversary of its first public BSL distribution, whichever comes first. Until then the covered code is source available. [Canvas](LICENSE-CANVAS.md), separate packages, content, artwork, [marks](TRADEMARKS.md) and [third-party materials](ATTRIBUTIONS.md) have their own terms. [Earlier grants](LICENSE-MAP.md#earlier-grants) remain in effect.

The SDK and the other MIT packages keep their [package licenses](LICENSE-MAP.md#software-content-and-other-materials). See [lessons and artwork](LICENSE-CONTENT.md), [notices](NOTICE) and the [source release checklist](docs/RELEASE_CHECKLIST.md#source-releases).
