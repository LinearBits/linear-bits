# Testing

Testing is evidence selected by risk, not a command repeated after every edit.

## Test ladder

### Fast PR checks

Each pull request and push to `main` or `development` runs the docs and OSS checks.
A separate job selects heavier checks from the complete diff against the PR base or previous
push SHA. It fetches the exact base when needed. Merge queues, missing host history, unknown
paths and classifier changes run the full matrix.

For a change to `.github/workspace-revisions.json`, each changed sibling selects its consumers.
ERP and Jobs pins retain backend unit tests, including Go tests that read frontend files. The
selector compares the exact old and new sibling trees before starting backend integration or
the three ERP database shards. Ordinary Markdown under `docs/`, TSX and CSS under `web/`,
TypeScript under the Jobs web shell, and the ERP shell's `learnRail.ts` and
`learnRail.test.ts` can skip the corresponding database suites. Host
database changes, backend changes, checkout mismatches and unavailable trees keep the
affected checks. Course, encyclopedia and Memory Language pins select their frontend jobs.
Browser extension, mobile and private pins have no consumer in the Fast PR matrix.
Edits to the production database gate, its verifier or its staging inputs select the
offline release-database regressions.

On pull requests and pushes to `main` or `development`, Fast PR checks run only the affected
fast lanes (changed-package checks, changed-file Prettier/boundaries/incremental typecheck/`vitest related`,
changed-package Go vet/lint/tests without `npm ci`, and a single-DB migrate+seed smoke check on
migration edits). Full suites (`shared-and-animations`, `learn-extensibility-gates`,
`content-pipeline-gates`, 4-shard `learn-web-unit`, `learn-detached-memory-language`, `backend-oss`,
full `backend-unit`, 4-shard integration-only `backend-integration`, and 3-shard `erp-database`) run
in [Nightly full CI](../.github/workflows/nightly-full-ci.yml) at 03:00 UTC daily, on manual
`workflow_dispatch`, or when a PR carries the `run-full-ci` label.

### Source release checks

Community setup runs the standalone source-export proof nightly (04:00 UTC) and on manual
`workflow_dispatch`. The ML job runs for changes affecting ML on pull requests, merge queues and
pushes to `main` or `development`. Python-only changes in the supported ML packages run there.
The suites use disposable data.

| Modules | Source release checks |
| --- | --- |
| Learn, Curriculum, Catalog | Production build, bundle budgets, seeded problem and asset proxy smoke checks, and optional company evidence and Work Search PDF fallbacks |
| Pad API, DB, collaboration | Migration and seed parity, generated SQL, Go test and build gates, local owner sign-in, relay readiness and Hocuspocus tests |
| Mobile and extensions | Mobile typecheck and tests, Capture and practice extension suites, and Job Companion tests plus reference and self-hosted builds |
| Shared, realtime and animations | TypeScript workspace tests and animation typechecks |
| AI Apply worker, edge, backup and runner | Service configuration and routing tests, backup tests, runner key generation and Piston image contract |
| ML | Locked uv workspace and lightweight test suites for Core, Hub, Pad, ERP, Resume, News and Voice |
| Credential contracts | The Go API tests cover the off-chain credential flow. The optional Solidity contract has no compiler or deployment job in this repository. |

### Native app checks

Run the bounded mobile checks independently of the web release sweep:

```bash
npm --prefix ../linear-mobile run typecheck
npm --prefix ../linear-mobile run lint
npm --prefix ../linear-mobile test
npm --prefix ../linear-mobile run parity
npm --prefix ../linear-mobile run export
```

The app compiles `packages/shared/src` and parts of `web/src` from this checkout (`watchFolders`
in its `metro.config.js`), so `npm run contributor:check` adds its typecheck and tests when those sources
change and the app is installed beside this repository.

Transport tests cover cookie/Origin requests, timeout and cancellation, locked content, read-save
acknowledgement, progress and library pagination, enrollment, and grading contracts. Lesson tests cover canonical blocks,
unsupported-content completion guards, and safe resource URLs. Export creates Android/iOS Hermes
bundles and a web preview; it does not compile or sign a native app binary.
Learning navigation tests cover recent activity, account-empty state, unavailable resume targets,
archived and unpublished material, duplicate lessons, and the difference between a finished activity
sequence and acknowledged course completion.
Image-quiz tests cover canonical question/artwork parity, stable answer identities after shuffling,
skipped and invalid answers, one quiz bank per course deck, protected-content isolation, and device
position compatibility. The generation check is `npm --prefix web run check-native-image-quizzes`.
TypeAlong tests compare native input directly against the canonical character engine, including
comments, whitespace, wrong keys, function-name jumps, section boundaries, and recall masking.
They cover locked/foreign content isolation, lesson example identity, native append/delete behavior,
validated server progress, sign-in returns, account separation, and cosmetic progress without mastery.
Progress-session tests cover an exit before the 900 ms debounce, slow-save ordering, concurrent
background/exit flushes, account cancellation, stale reads, server clipping, retry, and invalid values.
Typing-record tests check the canonical badges, whole-pass completion totals, independent personal
bests, twelve-run retention, duplicate retries, code-version/mode isolation, concurrent preference
updates, account cancellation/deletion, corrupt identities, disk failures, and real file restoration.
Device acceptance also checks native app reloads, completion-time/speed agreement, saved preferences,
larger code, a calm display, line numbers, and the recent-run/weak-key record.
Code-guide tests compare all four languages and both flows with canonical line, section, and concept
helpers, check caret alignment after jumps/comments, and reject locked/foreign metadata. Device
acceptance checks section browsing without progress changes, paused typing, recall peek/hide,
authored complexity labels, modal safe areas, and phone/tablet layouts.
Runner tests cover pricing and purchase boundaries, request retries, account cancellation, and
trusted verification contracts. Draft adapter tests use real temporary files to check restart
restoration, account/origin/problem isolation, stale reads and writes, cleanup scope, and disk errors;
they do not replace the Expo filesystem check in an installed native app.
Recall Dojo tests cover canonical export parity, answer-free native eligibility and public payloads,
publication/full-problem authorization, independent Dojo grants, confirmed prices, ordered stage
grading, version changes, saved-prefix validation, concurrent replay, and account isolation. Run
`npm --prefix web run check-recall-dojos` after changing its canonical content; see
[generation commands](BUILD.md#native-learning-app).

For synthetic authenticated UI checks, run `node ../linear-mobile/apps/linear-learn/scripts/native-smoke-server.mjs`.
It serves `127.0.0.1:8183` and accepts only `smoke@example.invalid` / `native-smoke-test`. It fetches
public content fixtures at startup, then keeps all writes and sessions in memory; its checkpoint
grades are deliberately synthetic. Point a simulator build at this URL with `EXPO_PUBLIC_API_URL`.
It serves article covers, figures, and room art from the checked-out Learn public assets for local
reader previews.
The local Google/GitHub buttons open an explicit synthetic provider page and exercise the system
browser callback, PKCE exchange, and cookie flow without contacting either provider. This verifies
client interaction and cookie handling, not production authentication or grading. Clear Metro's
cache when changing the API host, and keep production exports configured for the public API.
The fixture also allows credentialed browser requests only from `http://127.0.0.1:8185` for a local
Expo web preview; use that host rather than `localhost` to keep synthetic cookies on the same site.
The harness's runner responses are also synthetic: no submitted code is executed and no real judge
result is established. Runner/sandbox acceptance remains a separate check against an authorized
backend environment.
Both fixture tiers can save learner state. New signups are Free with zero hosted runs, and the seeded
Pro account starts with 100 per UTC day. Sample runs and verified submissions share the allowance
reported by `/api/learning/run-quota`. A retry of the same action and nonce reuses its charge.
`createSmokeServer` accepts `signupPlan`, `wallet`, `freeRuns`, and `proRuns` to vary this.
The synthetic Recall Dojo for `native-smoke-recall` has five stages and its own two-token grant,
separate from the three-token locked-problem fixture. Its HTTP tests exercise withheld answers,
wrong-answer feedback, saved correct-stage prefixes, idempotent replay, expiry, insufficient funds,
account isolation, and exclusion of Dojo records from public checkpoint results.
Run `node --test ../linear-mobile/apps/linear-learn/scripts/native-smoke-server.test.mjs` for
this isolated fixture suite; it does not establish deployed entitlement or grading acceptance.

Before distributing an app, verify both actual platforms with an explicitly authorized test account
and disposable learning state:

- Password and OAuth login, account creation/reset, session retention after relaunch, logout,
  account switching, and entitlement changes.
- Account export and share cancellation, private export-cache cleanup across sessions, reset-link
  handling, and account-deletion cancellation/acknowledgement with a disposable eligible account.
- Course enrollment and resume, structured lesson rendering, saved reading progress, checkpoint
  scoring, and rejection of changed checkpoint content.
- Home continuation after a saved lesson, recent-course ordering, accurate lesson totals, and
  practice-mode discovery at narrow phone and tablet widths.
- Problem/course/difficulty search, problem answer selection and explanation reveal, solution
  language selection, and the distinction between local practice and saved checkpoint results.
- Native code editing, JSON input, the Free daily run allowance and its used-up state, execution
  output, retained-request retries, verification-only retries, the one-time "verification needs Pro"
  state for Free accounts, and a deliberate new run after a consumed run.
  Verify that account changes during preparation cannot charge a run to the replacement account.
- Free accounts: course start and lesson navigation without saved progress, and the Pro prompt
  wherever saving is offered (course, lesson, Progress, Library reviews/mistakes, review rating,
  TypeAlong). Locked Pro-library problems show the Pro upgrade card, with token unlock only while an
  unlock price is active.
- Code draft restoration after a native restart, separate drafts across accounts/origins/problems,
  switching languages, device save errors, and cleanup limited to the deleted account.
- TypeAlong entry from problem solutions and lesson examples, language and flow changes, recall/peek,
  wrong keys, comment skipping, function jumps, punctuation shortcuts, long-line caret following,
  keyboard avoidance, background pause, restart, and server progress after reopening. Check both
  software and hardware keyboards on iOS and Android, plus failed-save retry and account switching.
  Open the code guide at a later line, browse a different section, and return to the same caret;
  check that recall content stays concealed until an explicit peek and is concealed again on closing.
  Type a small increment and leave or background the app before the debounce deadline. Confirm the
  final acknowledgement in the isolated API and after reopening; switch accounts with a save pending.
- Bookmark add/remove, library search and its three tabs, due review reveal/rating/persistence,
  mistakes, and return from a completed review to the Due review tab.
- Guided course/topic decks: authorized readings and memory scenes, locked/error recovery, final
  code rebuilds, language changes, restart, next topic, and device resume isolated by account and API.
- Data-structure picture quizzes: actual canonical artwork, full-screen zoom and panning, loading
  failure/retry/skip, correct and wrong feedback, previous-question state, restart, and transition to
  the reading cards. Check that picture practice never creates a saved checkpoint score.
- Pattern Quest discovery, full-bank answer submission, server score, answer review, restart,
  content-version changes, and sign-in returning to the requested quest.
- Recall Dojo discovery and return after sign-in, separate displayed token price and grant,
  wrong-answer feedback, all five ordered stages, server persistence after relaunch, content changes,
  account switching, and completion without awarding problem mastery. Verify published/full-problem
  access and Dojo access independently against the compatible backend.
- Token unlock: current balance/price, explicit purchase, stale-price rejection without debit,
  unlimited-plan responses, replay without a second charge, and fresh content after acknowledgement.
  Use synthetic tokens or a separately authorized disposable backend account for paid actions.
- Phone and tablet layouts, long collections, empty/error/retry states, keyboard focus and
  avoidance, large text, screen-reader labels, touch targets, and safe-area/tab-bar insets.

Local checks, synthetic flows, web screenshots, and bundle exports are separate evidence from an
installed iOS or Android binary. Record the platform, build, API target, and actions actually tested;
do not infer Android runtime acceptance from iOS results. Store distribution also needs signing
identities, privacy/account requirements, and Apple/Google review.

### 1. Focused iteration

Run the exact affected test file:

```bash
cd web
npx vitest run src/path/to/changed.test.ts --run
node --test scripts/changed-contract.test.mjs
```

Use browser verification for navigation, layout, persistence, or other behavior that a unit test
cannot prove.

Set `LINEAR_LEARN_URL` to the running app's origin and run
`npm --prefix web run check:landing-visual` to follow the platform home link into Learn and open
the free Two Sum room at desktop, tablet, and phone sizes.

`npm --prefix web run check:scroll-layout` checks registered routes at desktop, narrow-phone, and
short-landscape sizes, including nested scroll regions and the mobile drawer. Guest defaults follow
the public registry, Free/Pro defaults add Jobs and personal ERP paths, and verified Admin defaults
follow the admin module registry. It verifies the
session through `/api/auth/me` before counting route checks. Set `LINEAR_LEARN_URL` to the
checkout's preview and `LINEAR_LEARN_API_URL` when its API is not the default loopback port 8070.
Record both checkouts when preview and API use different sources.

Use `SCROLL_SMOKE_ROUTES` for comma-separated paths and `SCROLL_SMOKE_VIEWPORTS=320x640,667x320` for
focused dimensions. Native Chromium touch swipes and keyboard PageDown/Home run on `/` and `/home`
for guests and `/profile` for member sessions;
set `SCROLL_SMOKE_INPUT_ROUTES` to test additional pages. Input checks use existing controls and
exposed content; unsupported or absent targets are recorded separately. Comparison details are opened
before checking their table. Auto-hidden Interview chrome is revealed by pointer in Chromium and by
focusing its existing Workspace view control in WebKit; this does not claim native pointer coverage.
Optional welcome, page walkthroughs, and interview setup are dismissed through their controls before page checks;
their seen/skipped flags are device-local (`tourState.ts`, `interviewSetup.ts`), and the report records the dismissals.
`SCROLL_SMOKE_INTERACTIONS=wheel` selects the wheel-only pass. `SCROLL_SMOKE_REPORT` writes private
JSON evidence containing actual paths, roles, coverage states, inputs, and failures. Input totals
are split by coverage state. Access gates, redirects, unavailable features, missing pages, and
errors never count as authenticated interiors; unknown loaded-content sentinels remain
`authenticated-shell`. A signed-in empty workspace is not evidence of populated ERP modules.

For existing designated sessions, use `LINEAR_LEARN_SMOKE_ROLE=free` or `pro` with
`LINEAR_LEARN_SMOKE_SESSION_COOKIE_FILE` pointing to an owner-readable-only file containing the raw
session token. The existing `LINEAR_LEARN_SMOKE_SESSION_COOKIE` input also works; never supply both
or print a token. `SCROLL_SMOKE_REQUIRE_ADMIN=1` additionally verifies the authoritative admin
grant; `SCROLL_SMOKE_ADMIN_ROLE=owner` requires that exact existing role. The plan role must still
match the account. These checks do not create users,
grants, tenants, or workspaces.

For separate WebKit validation, install pinned Playwright into isolated local tooling, outside the
workspace dependency graph, and install its WebKit browser:

```bash
npm install --prefix .local/browser-tools --no-audit --no-fund playwright@1.65.2
.local/browser-tools/node_modules/.bin/playwright install webkit
SCROLL_SMOKE_BROWSER=webkit \
SCROLL_SMOKE_PLAYWRIGHT_PATH="$PWD/.local/browser-tools/node_modules/playwright/index.mjs" \
  npm --prefix web run check:scroll-layout
```

This is real desktop WebKit at the requested responsive viewport dimensions. It verifies wheel and
keyboard behavior; native iOS touch gestures, browser chrome, and keyboards remain device checks. Do
not count unsupported WebKit touch swipes as passed. Run `npm --prefix web run check:overlay-scroll`
for the shared Settings, sign-in, and search contracts, including constrained dialog bodies, reachable
controls, and stable background scroll. The coverage-summary tests run with
`node --test web/scripts/lib/scroll-smoke-contract.test.mjs web/scripts/lib/scroll-route-contract.test.mjs web/scripts/lib/scroll-route-inventory.test.mjs`.

Public Back/Forward restoration is covered by
[`publicPageScroll.test.ts`](../web/src/lib/navigation/publicPageScroll.test.ts), while
[`LandingPage.test.tsx`](../web/src/surfaces/marketing/home/LandingPage.test.tsx) covers section links.
Browser history acceptance distinguishes restored offsets, fresh navigation to the top,
and explicit hash navigation to a section.
Set `SCROLL_SMOKE_NAVIGATION=1` for the real-link Back/Forward, fresh-document, and native
hash-history checks; these results are recorded separately from route-render counts.

`npm --prefix web run check:all-routes` covers Learn routes and Jobs subpages,
including the pipeline, writing kit, hiring workspace, and settings. Run its public, Free,
and Pro session matrices against the isolated local stack; a module gate is not proof of
the underlying authenticated workflow.

For curated Code Studio content, run `npm --prefix web run check:code-studio-content`.
It checks that each assembly drill rebuilds the Go method shown to learners, including multi-function
methods whose pieces are authored by hand. The full `check:content` gate includes this check.
`check:quiz-correctness` also rejects generic prompts, stock answer labels, and quizzes that reuse
one explanation for their questions across 19 curated, 91 imported, and 271 prep practice quizzes.
The quiz generators preserve existing authored questions by default. `--force` can replace literal
quiz arrays but skips helper-authored quizzes; reviewed curated overrides remain generator owned.

### 2. Package confidence

```bash
make test                         # Learn Vitest + server contracts + orphan check
npm run test:shared               # shared package
npm run typecheck:shared          # shared package types
npm run test:realtime             # realtime collaboration package
npm run typecheck:realtime        # realtime collaboration package types
npm run test:sdk                  # @linearbits/sdk (Pad + ERP contract, pack contract, course tooling, UI kits, test hosts)
npm run check:linearbits-sdk-api  # @linearbits/sdk public API matches packages/sdk/api/
npm run test:sync-installed-packs # npm pack discovery, including ERP `./erp` exports and study kits
npm --prefix web run check:extensions  # in-tree extensions import only the SDK
npm run test:animations           # both animation packages shipped inside Learn
npm run typecheck:animations      # their package-local TypeScript contracts
npm run test:packages             # every other packages/* and extensions/* suite
npm run typecheck:packages        # their TypeScript contracts
npm --prefix extensions/study-journal test  # one of them alone
go -C backend/shared test ./... -count=1
go -C extensions/study-journal/backend test ./... -count=1
make backend-check                # hermetic Pad API vet, tests, and builds
make erp-arch                     # embedded ERP architecture tests: suite boundaries, table ownership, capabilities
make test-gates                   # unit tests for the gate runner and manifest
npm run test:scaffolds             # contributor module and migration generators
make test-edge-workers            # Cloudflare Worker contracts (linear-services/workers/*)
make test-services                # Hocuspocus and backups
make db-check                     # migration numbering/naming guard plus required seeds check
make docs-check                   # canonical docs and local links, plus the gate's own test
```

`make check` and `make test-all` include the animation tests; `typecheck:all` covers their package
configs. `make check` and PR Checks also run `test:packages`; `check:test-lanes` fails when a package
with a `test` script is missing from it. Learn's own Vitest include is limited to `web/src`, so it does not run tests under
`packages/anim-*`. The animations package runs both Vitest and its `.test.mjs` Node contracts.
The workspace extension modules (`study-journal`, `course-workbench`, `animation-hub`) and `@linearbits/recording-tools` live in-tree under `extensions/` and `packages/recording-tools/`, while the three Chrome browser extensions live in the sibling `../linear-browser-extension/` repository (`npm --prefix ../linear-browser-extension test`).
The service lane installs the AI Apply worker's pinned Chromium and runs it against loopback
fixtures. It requires OpenSSL and, on Linux, the Chromium system dependencies described in
[BUILD.md](BUILD.md).

Vitest uses four workers by default. Set `VITEST_MAX_WORKERS` to a positive integer when a local
machine needs a smaller worker pool; the strict functional-audit Vitest lane honors the same setting.

`npm --prefix web run test:audit:vitest` requires every selected test to execute, with no
skipped, pending, todo, or disabled tests. It reports its scope before running: the opt-in
Scribble draft authoring aid is excluded, and native image-quiz and Recall Dojo parity are selected only when
the optional sibling `linear-mobile` checkout exists. An audit without that checkout
explicitly provides no native parity evidence. Set `LINEARBITS_MOBILE_LEARN_ROOT` to require
a native checkout elsewhere; an invalid configured path fails, and a present checkout with
missing or stale generated data still fails its parity tests. The backend Recall Dojo content
export assertions always remain in the web audit scope.

`make backend-check` covers every backend module whose tests are hermetic. It first runs
`make backend-sqlc-diff`, which fails when the generated code in the per-owner `sqlcgen` packages under `backend/internal/`
is stale against `backend/db/queries/`. `backend/sqlc.yaml` lists the baseline migrations and a
timestamped migration pattern. `scripts/db/check-backend-sqlc.py` requires those inputs to cover
every canonical migration exactly once, in version order, including ERP migrations. It rejects
missing, extra, duplicate, or out-of-order inputs, then expands the validated paths into a temporary
configuration for sqlc. The ERP generates its separate `dbgen` package from its own queries and
schema inputs in `../linear-erp/backend/sqlc.yaml`.
Regenerate Pad's code with `make backend-sqlc-generate` (sqlc v1.31.1). The script uses a local binary
at that exact version when available and otherwise runs the pinned Go module. `backend/sqlc.yaml`
sets `omit_unused_structs`, so `models.go` holds a struct only for a table some query returns as a
whole row, and a schema-only migration leaves the generated package unchanged. `make backend-check` also runs `make erp-arch`, which verifies suite boundaries, table ownership,
plugin capabilities, import coverage, and seed-page/route parity against `../linear-erp/packages/erp-shared`
alongside this repository. `go test ./internal/archtest/` enforces the backend import layers: it
fails on an unclassified package, a new domain-to-domain import, or a stale allowlist entry, and
the same shrink-only rule holds environment reads outside `internal/platform/config`. Nightly full CI's
`backend-unit` job runs `make backend-vet`, `make backend-test`, `make backend-sqlc-diff`, `make erp-arch`,
and `make jobs-arch` on the pinned sibling revisions; Fast PR checks' `fast-backend` job runs the
affected subset on pull requests. A skip reason that names a file under the
workspace (the folder holding this repository and its siblings) is matched as `<workspace>/…`, so one
allowlist entry covers every checkout location. None of this stands in for database, Yjs, route, or
race evidence.
A test that needs Postgres lives in a file that starts with `//go:build integration`, so the unit
lane never compiles it and the integration lane (`-tags=integration`) always does. A database test
that skips itself without `TEST_DATABASE_URL` belongs in such a file, not in the skip allowlist. The
exception is a file whose helpers unit tests share; move those helpers into an untagged file
when you touch it.
Run that separate lane with a fresh disposable database named `linear_learn_audit_test`.

```bash
TEST_DATABASE_URL='postgres://audit:…@127.0.0.1:PORT/linear_learn_audit_test?sslmode=disable' \
  make backend-check-integration
```

Run `make backend-integration-check` for a disposable PostgreSQL 18 database with migrations,
seeds and race detection. It uses native PostgreSQL when available and Docker otherwise.
With native PostgreSQL and the ERP and Jobs siblings, it also provisions the two Unix-socket
databases for the legacy Jobs privacy test. Only the invoking OS account can assume the fixture
roles through that socket. The Docker fallback omits that test.

- For the curated animation check, first run `npm ci` and `npm --workspace @linear-anim/animations run build:manifest`.
- For the two live Pad tests, run `make -C ml smoke-pad-live` after `make backend-native`. The [local ML check](../ml/README.md#local-pad-integration-tests) starts its own database and gateway.
- Maintainers can set `INTEGRATION_ERP_SEED_DIR` to the local ERP development data directory
  containing `tenants/` and `development/` to exercise the embedded ERP bridge and hiring flows.
  Set `LINEARBITS_PRIVATE_ROOT` to the local private checkout for the original Studio corpus tests.
  Keep both directories outside the public source tree.

Never point `TEST_DATABASE_URL` at a developer, development, or production database. The lane
refuses anything but a loopback address and one of the three disposable database
names: `linear_learn_audit`, `linear_learn_audit_integration`, or
`linear_learn_audit_test` (`make pad-api-check` uses the last).

The embedded ERP's integration suite runs against a database migrated with `backend/db/migrations/`
(all ERP tables reside in the unified `erp` business schema). From `../linear-erp`:

```bash
createdb erp_integration_test
createdb erp_openapi_integration_test
export INTEGRATION_DATABASE_URL='postgres://…/erp_integration_test'
export OPENAPI_CONTRACT_DATABASE_URL='postgres://…/erp_openapi_integration_test'
make backend-database backend-test-database
dropdb erp_integration_test
dropdb erp_openapi_integration_test
```

`integration-tests.mjs`, a `linear-erp` script, runs the suite and fails when any integration test
skips for lack of a database. CI runs this suite on every `linear-erp` pull request (`check-database`)
and here in `erp-database` when a pull request changes `backend/db/migrations` or the pinned ERP revision.
The pinned revision must match the migration tree it expects, so bump `.github/workspace-revisions.json`
when changes span both repositories.

`make backend-test` compiles the ERP packages with the rest of the backend
module, so its hermetic skip registry lists each ERP test that waits for this database (or for
`LOYALTY_`, `POS_`, `PURCHASING_` and `OPENAPI_CONTRACT_DATABASE_URL`, or a live
`OPENAPI_LIVE_BASE_URL`), plus the few that read standalone ERP frontend and edge fixtures this
checkout does not carry. A new ERP skip fails the audit until it is registered there.

AI spend reservation tests use `TEST_DATABASE_URL` (or `AISPEND_TEST_DATABASE_URL`
for a focused run), require a loopback audit database or `linear_pad_cost_test_*`,
and create and remove their own isolated databases. The test role needs `CREATEDB`.
Run `go test -race ./shared/aispend ./shared/llm ./internal/domains/admin/admin
-run 'Test(PostgresReservations|StudioSpend|Reservation|Reserved|Uncertain|Rejected|AccountReservations)'`
from `backend/` to exercise concurrent admission, uncertain costs, retries, and UTC rollover.

The Jobs write-cost regression also needs `JOBTRACE_WRITE_COST_TEST_DATABASE_URL` pointing to an
empty loopback database named `linear_pad_cost_test_<suffix>`; it creates its minimal schema inside
a rolled-back transaction. The functional audit creates this separate empty database and passes it
to both integration modes. The hermetic skip registry permits these database prerequisites only
in hermetic mode, including the Jobs pipeline, company-discovery and error-reporting database tests.

The lane's skip audit rejects a skipped database test and a skipped live Pad ML test. Without a
running Pad ML (`LINEAR_ML_PAD_LIVE=1`, `LINEAR_ML_PAD_BASE_URL`, `LINEAR_ML_PAD_API_KEY`), the three
live-ML tests are reported as undocumented skips and the lane exits non-zero even when every test
that ran passed; `make learn-functional-audit` starts that service and runs the whole lane. The
native OAuth exchange test creates and drops its own database next to the disposable one, using
`NATIVE_AUTH_TEST_DATABASE_URL` or, by default, `TEST_DATABASE_URL`, so that role needs `CREATEDB`.
Engagement integration tests require `ENGAGEMENT_TEST_DATABASE_URL` pointing to an isolated,
migrated database with non-test Free, Pro, anonymous, and verified-email profiles. The functional
audit provisions these fixtures in its disposable database.
For a focused workflow rerun after integration has already passed at the unchanged backend
revision, a fast development audit may set `LEARN_AUDIT_SKIP_BACKEND_INTEGRATION=1`. This is
noncertifying and does not replace the integration result.

### 3. Build confidence

```bash
make typecheck
make build
```

The production build includes TypeScript, Vite, judge-bundle, and production-artifact checks. See
[BUILD.md](BUILD.md).

### 4. Release certification

`make check-fast` runs the parallel `fast` tier in `scripts/gates/manifest.mjs` (`--jobs 4`) for
quick local pre-PR verification (docs, DB checks, SDK/shared/realtime tests and lint, edge workers,
and workspace typecheck). `make check` is the large local release gate. Its gates, their order, and their commands are the
records in `scripts/gates/manifest.mjs`, run by `scripts/gates/run.mjs`, which stops at the first
failure and prints the wall time of every gate. `make check GATE_ARGS=--list` prints the list
without running it, `GATE_ARGS='--from <id>'` resumes at a gate, and `GATE_ARGS='--only <id,...>'`
runs a subset. It includes migration parity, runner attestation, audit, formatting, coverage,
content/design/generated checks, shared and realtime tests, both SDKs' unit and public API contracts,
installed-pack discovery, production-shaped Learn build and budgets, the
in-repo resume NLP checks (`make resume-ml-check`), and backend verification. Workspace typechecks and SDK checks cover `packages/*` and `extensions/*` in-tree alongside `../linear-erp` and `../linear-mobile`.
The résumé parser UI lives inside the Linear Jobs Résumé Studio (`/jobs/resumes?view=parser`), covered by the
Jobs tests (`../linear-job/web/apps/jobs/shell/resume-parser`); `make resume-parser-check` installs the NLP runtime and runs `make resume-ml-check`.

Two formatters are in use, each for its own folders, and CI checks both. Prettier formats `web/`
(the pre-commit hook and `npm --prefix web run format`). oxfmt formats `packages/`,
`../linear-erp/web` and `../linear-job/web` (`npm run format`).

Record hosted release evidence from local commands and deployed probes. If the
maintainer defers runner attestation, select the authorized local gates with
`--only` and record the omission. The default app shipping preflight still
runs the affected tests and build checks.

Before running `make check`, coverage, exact runner certification, `test-all`, or another large
sweep:

1. Ask the user to approve the size.
2. Record the exact commit and command.
3. Run it once for that unchanged commit.
4. Reuse the result for later release steps; rerun only if relevant inputs changed or the user
   requests it.

Exact Piston compatibility certification is separate and expensive. Decide with the cheap explain
command first:

```bash
npm --prefix web run check:runner-compat-attestation -- --explain
```

The hashed inputs are the gate's runtime import closure plus the pinned contract files. Type-only
imports (`import type`, `export type … from`) are not followed, so editing an interface does not
force recertification. The same is true of modules the gate imports or ignores because it does not execute them: design
diagrams, canvas views, practice quizzes, story data, the animation catalog manifest, runtime board
components, crash reporting, browser analytics/consent/feature-flag/run-token modules, and `package-lock.json`. The installed animation sources are hashed
directly. Git records those sources as `packages/anim-*`; that path is the same
input as `node_modules/@linear-anim/*`. When only plan-captured corpus or config files changed and both `executionDigest` and `planDigest` still match the committed schema-2 attestation (zero extracted runner tasks and zero executor files changed), `check:runner-compat-attestation` and `--explain` report `skip` without requiring recertification. Simulator problem modules whose runnable code, inputs, or cases change, along with the harness and the judge bundle,
still require recertification when they change. Keep anything the gate grades or executes under
`web/src/lib/run/` (for example the output comparators in `runnerOutputMatch.ts`) rather
than importing UI or store modules from the gate. Glob expansion reads only the directory a glob
names, not the whole Learn tree. `--explain` names hashed files that changed since the
attestation commit. Other paths are listed only when they are dirty in the working tree.

If every listed path is `skip`, do not regenerate. If any path is `must`, ask before running:

```bash
cd web
npm run check:runner-production-compat -- --write-attestation --incremental
```

After a clean schema-2 certification, the exact gate can reuse unchanged problem and lesson-snippet
groups from that committed attestation:

```bash
npm --prefix web run check:runner-production-compat -- --write-attestation --incremental --plan-only
npm --prefix web run check:runner-production-compat -- --write-attestation --incremental
```

The certification gate reads the merged judge suite, so run it with the private hidden corpus
present (`LINEARBITS_PRIVATE_ROOT`, after `npm --prefix web run build:judge`); without it the gate refuses to run
rather than certify the public samples alone. Adding `--piston` with `RUNNER_CERTIFY_PISTON_URL` and
`RUNNER_CERTIFY_PISTON_TOKEN` instead judges every certified suite on a staging Piston through
the production executor; that mode is evidence only and refuses `--write-attestation`
(see [code-run.md](code-run.md#trusted-judge-the-hidden-suite)).

The plan-only line reports the number of changed tasks before any program runs. Reuse requires every
baseline program and case to have passed without a fallback or timeout, identical task inputs within
each reused group, the same executor code (`executionDigest`), production policy, pinned runtimes, and Piston image,
and no changed hashed input outside the plan-captured corpus, config, and generated support (`isPlanCapturedCompatibilityInput`).
The gate auto-discovers pinned local toolchains in `~/.nvm` (Node `24.19.0`) and `~/sdk` (Go `1.16.2`, JDK `15.0.2`).
The attestation records the baseline commit and the reused/executed counts. If those conditions do
not hold (for example when `executionDigest` or the runtime contract changes), the incremental gate fails and the full exact command (`npm --prefix web run check:runner-production-compat -- --write-attestation`) is required. A schema-1
baseline also needs a plan snapshot reproduced from its committed checkout; this is a one-time
migration to schema 2, not a reason to recertify unchanged tasks.

New runnable lesson blocks must first enter the certified snippet manifest. The ordinary exact gate
now refuses to skip a runnable block without support. Run the pinned gate in snippet discovery mode
with `PRODUCTION_COMPAT_REPORT_PATH` pointing to a disposable JSON report, then pass that passing
report to `vite-node scripts/runnerVariantSupportGeneration.mts -- --snippets-from-report <path>`
from `web/`. Review the generated manifest and run the full exact gate with
`--write-attestation` before shipping; the normal runner test requires one support row for every
lesson block marked `run`.

The course-pack browser check opens the Go, Java, Python, and Mathematics
repository pages. It checks a standalone chapter, lesson, practice problem, and
checkpoint for each pack, then follows that chapter into Learn. It searches
the syllabus, marks a lesson read, runs a certified lab, checks the chapter's
practice explainer, and grades the checkpoint against isolated PostgreSQL.
The Math lane also opens its original chapter and verifies the old lesson ID.
Run `npm --prefix web run test:language-course-e2e`
with the disposable Pro fixture password file in `LEARN_COURSE_AUDIT_PASSWORD_FILE`.
The default loopback ports are 56521 for Pad API, 56522 for Learn, and 56523
through 56526 for the previews, in that order. Set `LINEAR_COURSE_APP_ORIGIN` on the previews
to match Learn and configure the sandbox as described in [Code runner](code-run.md).

Pre-flight with `-- --plan-only` first: it loads the corpus and builds every task against the pinned
toolchains, then exits before executing, so corpus errors surface in seconds.

The corpus is `loadRunnerCompatibilityPlugins()` in `web/scripts/runnerCompatibilityCorpus.mts`.
The synchronous `importedPlugins` and `prepPlugins` lists are scene-only plugins: their `inputs` are a
single `concept` or `scene` placeholder, their runner cases point at inputs they lack, and prep quizzes
fall back to generic ones. Any generator, gate or test that reads `inputs`, `runnerCases`, `record`,
`View`, `verdict` or `quiz` must load the corpus. Problem briefs, runner and hidden cases, the content
seed and the judge bundle already do. Meta- and code-only readers may keep the sync lists.

Never edit `inputDigest` by hand. The pinned production contract is Go `1.16.2`, Java `15.0.2`,
Python `3.12.0`, and TypeScript `5.0.3`. Commit N is releasable only when its checkout already
contains the attestation generated from those exact runtimes.

## Local completion audit

Use the bounded readiness diagnosis first, then the isolated audit when the whole current product is
in scope:

```bash
make learn-doctor
make learn-functional-audit
```

The doctor reports unavailable services and capabilities individually and exercises ML inference,
collaboration, and sample code execution; point it at a test-only local stack. The functional audit pins
PostgreSQL 18, applies migrations and seeds twice, clones a separate disposable database for
backend integration before local API owner bootstrap, and starts test-only local services with health
waits, conceals generated credentials, and cleans up its database and processes. It must not reuse
an existing database, account, provider configuration, or deployed environment. When another local
stack owns the default ports, use the five validated `LEARN_AUDIT_APP_PORT`,
`LEARN_AUDIT_API_PORT`, `LEARN_AUDIT_HOCUSPOCUS_PORT`, `LEARN_AUDIT_PADML_PORT`,
and `LEARN_AUDIT_CATALOG_PORT` overrides documented in
[DEVELOPMENT.md](DEVELOPMENT.md); all active ports must be distinct.
For a development-only run that deliberately skips the runner attestation disposition, set
`LEARN_AUDIT_DEV=1 LEARN_AUDIT_SKIP_RUNNER_ATTESTATION=1`. The audit reports non-certifying
evidence; leave this switch unset for release certification.

On macOS, add `LEARN_AUDIT_LOCAL_RUNNER=1` with `LEARN_AUDIT_DEV=1` to execute
the samples and workflow in the [local sandbox](code-run.md) without loading the
hosted runner credentials. This needs `sandbox-exec`, Go, Python, Java and TypeScript.
The audit still checks API token minting. The sandbox does not verify hosted token enforcement.

### Memory Language quiz progress

Open the decoder in a fresh authenticated browser while the saved progress request is pending.
It should resume on the first unfinished spread until the learner chooses a chapter or starts
answering. Guest practice can carry into the first signed-in session that can save progress.
Switching from one signed-in account to another discards unfinished answers, and an in-flight
progress batch must stop before submitting any remaining answers.

### Mind Map Deck

Check Back and Forward between the hub and the Arrays deep link. The board remains the same and
the page title and canonical URL follow the address. In recall mode, returning to a different map
starts with its pieces hidden. A scene link can still reopen its dialog through browser history,
and the deck's arrow shortcuts stay inactive while that scene loads or remains open.

### Route rendering matrix

[`check:all-routes`](../web/scripts/smoke/learn-all-routes-smoke.mjs) builds its route
inventory when it starts: the named app, legal, and redirect routes in the script, plus one route
for every public problem and Memory Language chapter in the SEO route-shell manifest, with each
route's expected state taken from the live site feature flags. It checks each route at desktop and
mobile sizes for one role per run. Run it separately as public, authenticated Free, and
authenticated Pro; the full matrix is `routes x 2 viewports x 3 roles` render checks. Each run
ends by printing `All-route smoke passed for N routes at 2 viewports (M checks).`; record those
totals, not a number copied into this guide:

```bash
export LINEAR_LEARN_URL='http://127.0.0.1:4431/'
LINEAR_LEARN_SMOKE_ROLE=public npm --prefix web run check:all-routes

LINEAR_LEARN_SMOKE_ROLE=free \
LINEAR_LEARN_SMOKE_SESSION_COOKIE="$FREE_SESSION_COOKIE" \
  npm --prefix web run check:all-routes

LINEAR_LEARN_SMOKE_ROLE=pro \
LINEAR_LEARN_SMOKE_SESSION_COOKIE="$PRO_SESSION_COOKIE" \
  npm --prefix web run check:all-routes
```

Load the two cookies from a protected, untracked source and never echo them. The matrix asserts role
identity, entitlements and gates, final URLs, overflow, media, network failures, and browser console
errors. It checks that all three roles can read the Studio problem and open Scratch, then verifies
the role-specific access control on the Studio Run route, using the account's current Free run
allowance for its expected state. For a loopback stack started with the runner disabled, set
`LINEAR_LEARN_SMOKE_RUNNER_DISABLED=1` to verify the unavailable control while keeping the Studio
rendering check. The separate workflow audit verifies actual execution.

To check authenticated Free and Pro route rendering against disposable local sessions without
repeating the full audit's unrelated test lanes, run separate isolated audits with
`LEARN_AUDIT_DEV=1 LEARN_AUDIT_FAST=1 LEARN_AUDIT_FAST_AUTH_ROUTES=1` and
`LEARN_AUDIT_FAST_AUTH_ROLE=free` or `LEARN_AUDIT_FAST_AUTH_ROLE=pro` before
`make learn-functional-audit`. Authenticated roles use one browser worker by default. The disposable API uses
`API_RATE_LIMIT=1000` because exhaustive Pro sweeps cold-load roughly 50 reads per page and
exceed normal interactive read budgets even with one worker. Production limits remain unchanged;
backend rate-limit tests independently verify normal bursts, session isolation, address ceilings,
and separate write/sign-in budgets. These runs use the
isolated catalog fixture and remain noncertifying; the public role still needs its own route
sweep. For a focused rerun, set
`LEARN_AUDIT_FAST_ROUTE_IDS` to comma-separated route IDs such as `pricing,calendly`; leave it
unset for the complete authenticated matrix.

For local password sign-in and entitlement testing, use the isolated test
accounts. For an interactive Google or GitHub test, configure a test OAuth
client using the [API environment example](../backend/.env.example). Use the
same browser origin for the sign-in start and its registered callback so the
binding cookie is available on return. Record live production provider
verification separately in the [release checklist](RELEASE_CHECKLIST.md#production).

### Workflow evidence

Run `LEARN_AUDIT_FAST=1 LEARN_AUDIT_FAST_WORKFLOW=1 make learn-functional-audit` to exercise the
disposable development browser and live PadML integration without a frontend build. The full audit
builds Learn and checks PWA offline behavior separately. To check both manually with an existing
compatible build and disposable workflow stack, run `npm --prefix web run check:workflow`.

Verify state-changing and multi-service behavior separately from navigation:

- Public: landing, pricing, onboarding, password login/logout, authentication and recovery failures, public rooms, and
  explicit gates.
- Profile: change the disposable Free profile's display name in the browser, reload and confirm it,
  open the Support deep link, verify export ownership, and restore the original name.
- Global search: press Enter just after typing to open the matching result, including saved plans
  that arrive from the API after the local results settle. Repeat while closing and reopening
  search or switching accounts before results settle, and verify that the queued keystroke does
  not open a result in the new context.
- Free: progress, reads, notes, plans, quizzes, FSRS reviews, Dojos, cold-reload persistence, and
  all 24 runnable public problems. YouTube Studio needs a signed-in free account: create and edit
  a script, confirm an API revision and reload, save a prompter note, and switch accounts to verify
  isolation. Check extension script handoff and queued note sync separately from the web save.
- Pro: open a lesson from the course syllabus, mark it read, verify the saved record through the
  API, and check the read control in a fresh browser. Cover the full library and depth tools,
  debug tracing, assessments, exports, and Go/Python/Java/TypeScript token-mint-to-execute flows.
- Jobs: save a tracker entry in the local browser, verify it after a cold reload, check that a
  second account cannot see it, and clean up the entry. Verify that the weekly target stays in
  the browser where it was set.
- Admin: permission and read checks for every registered module. Mutation-capable modules
  run a bounded local write, read, audit assertion, and rollback; compiled mail templates are
  explicitly read-only and prove their registry, server preview, rejected write method, and zero
  audit write. Audit log, System, Growth, Jobs, and Error reporting prove their read-only views and API data; the standalone
  YouTube Studio proves role-gated access and its read-only data. Docs proves owner-only handbook
  navigation, search, source references, and deep links.
- Runtime: two-client collaboration and study-board browser creation, admission, shared edits,
  ideas-board notes, sections, labeled connections, catalog-linked problem and memory-room cards,
  shared votes and timer, reconnect persistence, guest removal, and
  responsive panes; direct PadML health and deterministic codelang rules; deterministic
  recommendations, the retired-echoes response, and similar-item ranking through the authenticated
  Pad API using three local fixture vectors. The audit checks returned neighbors against the live
  catalog. Hosted embedding generation is outside this check. Browser checks also cover offline
  recovery, PWA updates, responsive behavior, and asset loading.

Provider delivery remains stub/contract-only locally: Stripe, OAuth, email/SMS, storage, OpenAI, and
voice checks must never be described as live provider proof. Default-off previews, development labs,
and content without a current renderer stay unadvertised and fail closed; they are not unexpected
skips in the current-product matrix.

API regression and stress setup preverify only their reserved `example.invalid` fixture addresses
inside disposable `linear_pad_bruno_*` or `linear_pad_stress_*` databases. This lets Pro grants
exercise saved-learning behavior without an inbox; activation remains separate auth-test evidence.

### 5. Deployed smoke

Check readiness through the same public origin the browser uses. Confirm
that the Learn response reports the promoted release.

```bash
LINEAR_LEARN_URL='https://linearbits.com'
curl -fsS "${LINEAR_LEARN_URL}/readyz"
curl -fsS "${LINEAR_LEARN_URL}/api/readyz"
```

Use the production checklist for browser, collaboration, and authenticated
persistence evidence. The staging-smoke script targets a direct development QA
origin and persists a synthetic crash report as part of its checks.

The console-error budget opens about 20 key public pages in headless Chrome and fails on any
`console.error`, uncaught exception, or browser-logged error such as a failed resource load. It
only navigates, is not part of `make check`, and needs a preview or deployment URL:

```bash
LINEAR_LEARN_URL='https://linearbits.com' \
  npm --prefix web run smoke:console-errors
```

## Authenticated persistence release test

Use the existing Google release-test account designated by the maintainer. Never create a new
account. With user authorization, write one harmless lesson-read or learning-progress record, open a
fresh authenticated tab or cold reload, and verify the record remains. Do not use checkout, payment,
destructive account actions, or unrelated customer data.

Pad API startup also seeds reserved QA logins `test1@linearbits.com` through `test20@linearbits.com`
when `SEED_TEST_USER_PASSWORD` is set in a non-production runtime. Those rows are marked
`profiles.is_test`. Keep them in the isolated local QA stack and use the
designated release-test account for production persistence checks.

## Evidence language

- “Tests pass” names the exact command and scope.
- “Build passes” means the production artifact completed.
- “Deployed” includes the Railway environment and release identifier.
- “Customer-ready” additionally includes migrations/seeds, readiness, public smoke, browser flow,
  authenticated persistence, and any payment/telemetry contract in scope.

For private résumé-source compaction, use a disposable migrated database with
`TEST_DATABASE_URL` and run
`GOWORK=off go -C ../linear-job/backend test -race -tags integration ./resume ./employer -run 'Test(ObjectSourceCompactionPreservesReaders|SubmissionReadsCompactedSource|ResumeOriginalFileIndexRoundTrip)'`
from the repository root. This exercises checksum-conditional release, retained file sizes,
owner/variant reads, new uploads, backfill, outage rejection, trash restoration, and
employer submission snapshots. No live database or bucket belongs in this test run.

Résumé housekeeping checks include `TestOriginalCleanupDrainsMultiplePagesPastFailures`
and `TestOriginalCleanupHasItsOwnTimeBudget` in the ordinary résumé suite. With the same
disposable database, `TestOriginalCleanupLocksAndRechecksReferences` verifies concurrent
replicas, relink protection, and retained metadata after an object deletion failure.

`TestUploadBudgetsAcrossReplicasAndTrash` uses a disposable migrated database to prove
concurrent daily byte/attempt reservations, UTC rollover, and retained quotas including
trash and object-only sources. `TestUploadBudgetRejectsBeforeProcessing` and
`TestUploadBudgetAlsoBoundsReprocessing` check refusal before extraction/work begins;
the résumé intake error tests keep quota errors from offering immediate retry guidance.
