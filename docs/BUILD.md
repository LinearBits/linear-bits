# Build

## Learn production artifact

```bash
make build
```

This runs the `web` production pipeline: browser and Node TypeScript checks, PWA icon and
judge-bundle generation, certified runner-support validation, Vite build, production-server
validation, and judge-bundle validation. The artifact is `web/dist/`. Hidden JavaScript source maps are extracted by
`web/scripts/extract-error-maps.mjs` to
`web/.private-error-maps/<VITE_BUILD_ID>/` before the public artifact gate. Preserve that
private build artifact and upload its `.js.map` files under the same exact release in
Admin → Error reporting → Private source maps. The manifest records the release and asset list.
The Docker runtime copies only `dist`, never this private directory; the production artifact gate
continues rejecting every `.map` left under `dist`. Older releases without maps retain raw stacks.
After the gates, `web/scripts/precompress-dist.mjs` stores a maximum-quality `.br` copy beside each
hashed script and stylesheet. The production server sends those copies to browsers that accept
Brotli, and compresses on request when a build has none.
Learn copies public assets with the production exclusions applied. Full-resolution workshop
previews and private book inputs stay in the source tree and use no temporary space in `dist`.
A local build with no build id uses the `local` artifact directory; hosted release builds must keep
their injected build identity. Keep the animation
package version pinned to the one covered by runner support until the exact runner gate refreshes
that support and its attestation.
The PWA precaches the mobile AVIF and desktop WebP landing hero; the 800px WebP fallback is cached
on request by the public-media runtime rule, keeping the first-install shell within its size budget.
The Learn build also syncs the Creators Chrome extension download from the sibling
`../linear-browser-extension` repository (`extensions/creators`, staged into `.release-deps/linear-browser-extension` for Docker builds)
to `web/dist/downloads/linearbits-capture-extension.zip` via `npm --prefix web run sync:capture-extension`.
The extension source and versioned store-submission ZIP builds live in `../linear-browser-extension/extensions/creators/`. The ZIP
contains only the extension's built files, with `manifest.json` at its root.

## Browser extensions

The Chrome MV3 browser extensions live in the sibling `../linear-browser-extension/` repository (`extensions/creators`, `extensions/job-companion`, and `extensions/leetcode`), pinned for CI and hosted Docker builds in `.github/workspace-revisions.json`.
Learn packages its Creators download during `web`'s production build (`npm --prefix web run sync:capture-extension`); set `LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE=1` to require it rather than degrading gracefully in standalone checkouts.
The download uses the build's public Learn origin. Set `CAPTURE_TRUSTED_ORIGINS` to the full
comma-separated list of trusted studio origins for script transfer, including the exact port for each
HTTP loopback origin used during development. Set it to `none` to disable script exchange. The
reference build also supports local studios.

Build and package Job Companion from `../linear-browser-extension/extensions/job-companion/` with `npm run build`
and `npm run package` (or `npm --prefix ../linear-browser-extension run build:job-companion`). Set `JOB_COMPANION_WORKSPACE_ORIGIN` to the installation's workspace origin
and `JOB_COMPANION_PACKAGE_DIR` to write the release ZIP and checksums to a separate directory.
See `../linear-browser-extension/extensions/job-companion/README.md` for pairing and connection
settings.

Build the LeetCode practice extension with
`npm --prefix ../linear-browser-extension run build:leetcode`.
Set `LEETCODE_LEARN_ORIGIN` to the deployment that serves the room walkthroughs.
Set `LEETCODE_PACKAGE_OUT` to write the ZIP to a different path.
Edit `../linear-browser-extension/extensions/leetcode/src/roomCatalog.js` to change shipped mappings.
The single-account self-hosted AI Apply worker lives in the sibling `../linear-browser-extension/services/ai-apply-worker/`.
Install with `npm ci --prefix ../linear-browser-extension/services/ai-apply-worker` and
`npm --prefix ../linear-browser-extension/services/ai-apply-worker run browser:install` (Linux hosts also need
Playwright's Chromium system dependencies). It loads the same source runner and page routines
from its own repository's `extensions/job-companion/` (or staged `.release-deps/linear-browser-extension/extensions/job-companion/`) into a private
Chromium extension; there is no separate form-filling implementation.
Run `npm --prefix ../linear-browser-extension/services/ai-apply-worker test` for configuration/account-isolation checks
and `npm --prefix ../linear-browser-extension/services/ai-apply-worker run test:browser` for a real Chromium flow against
local synthetic API and HTTPS employer fixtures (requires `openssl`). The browser test verifies
confirmed submission, one claim per tick, CAPTCHA handoff, and a pause that survives restart;
it does not submit to real employers.
The browser TypeScript pass uses the same 8 GiB Node heap as `npm --prefix web run typecheck`; the default
4 GiB heap can spend over a minute in garbage collection before failing on this project.
Local Learn and animation typechecks reuse separate ignored TypeScript build-info files after the
first pass; a clean install runs the full check.

Scribble (doodle) explainer specs contain verbatim reference solutions, so they never enter a
runtime bundle. `npm --prefix web run export-scribble-specs` exports them to
`backend/internal/domains/learning/content/scribble_specs.json`, and `GET /api/content/problems/{id}/doodles` serves
one only to viewers the problem's solution gate admits; the browser ships just the generated id list
(`src/content/_generated/scribbleSpecIds.ts`). `check-scribble-specs` fails when either drifts.
Installed packs declare their Doodles availability in their public animation metadata.
Their gated scenes come from the private pack catalog.
Each alternate solution (a Go `variants/` row) has its own explainer under
`specs/<course>/<itemId>/<approachId>.ts`; `?method=<approachId>` serves it only while that
alternate's code survives the viewer's gate (Pro unless learning is free).

For the Railway-shaped artifact and budgets, use the release gate rather than inventing a different
build:

```bash
make check
```

`make check` is large; follow the approval and no-repeat rules in [TESTING.md](TESTING.md). Its gate
list lives in `scripts/gates/manifest.mjs`; print it with `make check GATE_ARGS=--list` and resume a
failed run with `make check GATE_ARGS='--from <gate id>'`.
It runs the release deployment contracts, the content Vitest and memory-room Node tests once through `test:ci`, retains the
static validators, and reuses `typecheck:all` before the production build. A standalone
`make build` still runs its own browser TypeScript pass.

## Learn build and shared typechecks

```bash
make build-all
make typecheck-all
```

The build covers `web` (`src/shell/`, `src/surfaces/`, `src/modules/`) plus `@linear-anim/*`. The typecheck covers `web`, the in-tree `packages/*` libraries/SDKs, and the two animation packages (`anim-runtime` and `anim-animations`). Games, the company site, Admin, the résumé parser, and the other integrated surfaces build inside `web/` (`web/src/surfaces/` and `web/src/modules/`), Linear Jobs comes from `../linear-job`, and Enterprise/ERP modules come from `../linear-erp`.

## Required build context

Shipping Node builds and containers use exactly Node `24.19.0`. The root `.nvmrc`, package
engine, Learn, Pad API, and Hocuspocus images, and staged animation images must move together;
floating major tags are not release inputs.
`make build`, `make check`, and the Learn npm build stop immediately when the local Node version
differs, before starting the expensive TypeScript pass.

The Learn Docker build caps the Node heap at 1536 MiB, limits Rust build workers to two, and skips
the full browser TypeScript pass, which the release preflight and `make check` already run. It still
checks the Node config, builds the production bundle, and verifies the bundle and offline budgets.
Run the full preflight on the exact release commit before shipping; `--no-check` is only for a
commit already checked locally.

`web/package.json` depends on the in-repo animation workspaces
`packages/anim-runtime` (which also provides `@linear-anim/runtime/loader`) and
`packages/anim-animations` (`file:../packages/anim-*`). The Learn image copies those directories, so a GitHub
snapshot of this repo is enough. `node scripts/anim-dependency-source.mjs --status`
checks that those dependencies still point at the workspaces.
The Docker dependency stage copies their manifests before `npm ci`; the full source arrives in the
build stage. Editing an animation no longer invalidates the package-install layer.
The runtime image's pinned `serve` install also reuses the service's npm cache.

`../linear-private/linear-bits/scripts/stage-app-context.sh` assembles the minimal unified context that `make ship-prod` uploads and the
Release image workflow builds ([CI-built release image](DEPLOYMENT.md#ci-built-release-image)). The
paths it stages are listed once in `scripts/lib/app-context.json`, which `../linear-private/linear-bits/scripts/ship.sh` and the
app watch patterns in `../linear-private/linear-bits/.railway/railway.ts` also read. Its check fails unless the in-repo animation
dependencies match `packages/anim-*` in the lockfile:

```bash
make app-stage-check
```

The staged image includes the root `tsconfig.base.json` for `build:judge`, the SDK workspace,
and `scripts/ensure-content-sync.mjs` to generate the curriculum registry during the build.

Hosted enterprise images also stage the sibling `linear-erp` and `linear-job` sources at their pinned Git revisions; `extensions/study-journal/backend` lives in-tree. For a committed
all-in-one image, create a fresh context and stage the release dependency sets:

```bash
context="$(mktemp -d)"
git archive HEAD | tar -x -C "$context"
node scripts/stage-release-dependencies.mjs --target all --dest "$context" --require-pushed
docker build -t linearbits:local "$context"
```

The helper records source hashes in `.release-deps/manifest.json`; this directory is
ignored by Git. Production images require ERP and Jobs source (`LINEARBITS_REQUIRE_ERP_SOURCE=1`,
`LINEARBITS_REQUIRE_JOBS_SOURCE=1`), while ordinary standalone OSS builds fall back to empty ERP and Jobs stubs.

## Generated inputs

Web fonts are self-hosted under `web/public/fonts` (latin subset, one stylesheet per family,
licences in `public/fonts/licenses/`), so no page contacts Google Fonts. After adding a theme font
family, refresh them with `npm --prefix web run fetch-self-hosted-fonts` and commit the output;
it is a network fetch, so it is not part of `check:generated`.

The crawler shells in `public/seo-route-shells.json` carry the Terms, Privacy, Refunds, Cookies,
Sub-processors and Help text replayed from the `platform.pages` writes in `backend/db/migrations`
(`src/lib/seo/cmsPagesFromMigrations.ts`). A migration that writes those pages in a SQL shape the
replay does not know fails `build-seo-assets` with the migration's name.

Do not edit generated manifests, SQL exports, problem briefs, memory indexes, judge bundles, runner
cases, or SEO output directly. Use the matching `build-*`, `generate-*`, `export-*`, or import
script in `web/package.json`, then run:

```bash
npm --prefix web run check:generated
```

The Pad API wire types in `packages/shared/src/api/_generated/` are generated from the Go structs
listed in `backend/cmd/gen-api-types/spec.go`: the content models, `profile.Profile`, the entitlement
catalog and `UnlockHint`, and the learning contracts. After changing one of those structs or its
`json` tags, run `npm --prefix web run build-api-types` (it needs the Go toolchain) and
commit the output. `check-api-types` in `check:generated` and `go test ./cmd/gen-api-types` both
fail when it is stale. A response slice or map is typed `| null` unless `nonNilFields` in `spec.go`
names where the server makes it non-nil. Client names and deliberate narrowings live in
`packages/shared/src/api/types.ts`; never re-declare a wire field by hand. The learner-state rows
the web and mobile clients both read (progress, reviews, notes, enrollments, reads, assessments,
checkpoint grades) are declared once in `packages/shared/src/api/learningRows.ts`; the web's
`learningApiModels.ts` re-exports them.

When Scene Book catalog art changes, run `npm --prefix web run build-scene-book-thumbnails`
and commit the generated manifest and WebP files. `check-scene-book-thumbnails` verifies the local
256-pixel derivatives without downloading the source art.

After publishing revised problem room art to the static catalog, refresh its public share cards with
`OG_PROBLEM_ITEM_IDS='first-id,second-id' npm --prefix web run build:og-problem-images -- --force`.
The IDs limit the render to the changed problems; commit their JPEGs.

When the array or DP memorize data, or a graph memory card, changes, run
`npm --prefix web run build:typealong-memory-profiles` and commit
`broadMemoryProfiles.ts`; `check:typealong-memory-profiles` in `check:generated` verifies it.

When a depth room or its room spec in `../linear-memory-language/docs/memory-room-specs`
changes, run `npm --prefix web run build:depth-room-summaries` and
`npm --prefix web run export-depth-rooms`, and commit
`memory-room/depthRoomSummaries.generated.ts`, `memory-room/localDepthRoomSpecs.generated.ts` and
`backend/internal/domains/learning/learning/depth_rooms.json`. The export joins each served room to
its v3.1 spec (by room id, spec filename or preview plate) and carries the spec's causal-inference
chain and publication state: a `published` spec keeps the room's verified claim, a `test` spec
serves it as unreviewed, and a served room with no spec, or a v3.1 card without its chain, fails the
export. The depth rooms are Pro: a production
bundle carries only the published walk cards, and the rooms themselves (doors, turns, code, facts,
probes and the standalone solutions) come from `GET /api/learn/depth-rooms/{itemId}`, which
requires `problem_scenes` and `premium_content` and serves the embedded export. The export builds
the rooms as a production build would (`NODE_ENV=production`, `--mode production`), so drafts stay
out. The authoring modules (`memory-room/local*.ts`) load only behind `import.meta.env.DEV`.
`check:depth-room-summaries` and `check-depth-rooms` in `check:generated` verify both files, and
`check:paid-boundaries` fails a `dist/` that contains an authoring chunk or a depth-room turn.

When a depth room's Build steps or a problem's Go, Java or Python reference solution changes, run
`npm --prefix web run build-depth-room-language-steps` and commit
`src/content/_generated/depthRoomLanguageSteps*`. It copies each room's steps from the Java and
Python reference solutions and emits a room only when every step passes `checkLanguageSteps` (lines
in order in the reference, no repeated step, well-formed blocks); other rooms keep their labelled Go
steps. Append `-- --report` to list why each room fell back. `check-depth-room-language-steps` in
`check:generated` verifies it.

For the original Memory Language quiz plates in `web/public/assets/memory-language/quiz/`,
run `npm --prefix web run build-memory-language-quiz-sources` after changing a plate. This
regenerates the responsive images and their source manifest; `check:generated` verifies them.

When Memory Language cipher art or its crop settings change, run
`npm --prefix web run build-memory-language-cipher-art` and commit its manifest and WebP
files. Room signs use the generated 224×168 tile variant; detail views use the larger art.
`npm --prefix web run check-memory-language-cipher-art` checks the generated files.

The Memory Language sources live in the sibling `../linear-memory-language` checkout: the grammar and
book docs, room specs, the Designed-Asset catalog workstation (`catalog/`), and the authoring
art (`assets/`). Learn's generators read them through `web/scripts/lib/memoryLanguage.mjs`
(`MEMORY_LANGUAGE_DIR` overrides the location); their source checks skip with a notice when the
checkout is absent unless `LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE=1`. On GitHub Actions a
missing checkout fails them unless that variable is `0`.

After changing the canonical Memory Room Grammar, refresh the Learn module and both
workstation mirrors before authoring another room:

```bash
npm --prefix web run build-memory-room-grammar
npm --prefix web run build-memory-language-inference-assets
MEMORY_ROOM_WORKSTATION=/absolute/path/to/linear-asset/Designed-Asset npm --prefix web run build-memory-language-inference-assets
node /absolute/path/to/linear-asset/Designed-Asset/tools/room-render-context.mjs <room-id> --check
```

The workstation check compares its full grammar and machine export with the canonical
document and resolves the room's current asset briefs and reference images. It stops
authoring if any copy is stale or a trap block was dropped from the render prompt.

When a reviewed catalog problem room changes, refresh only its parent and extended WebPs
alongside approved visual cues, then rebuild the local catalog manifest:

```bash
node scripts/sync-designed-memory-rooms.mjs --additive-visual-cues --refresh-room-ids=problem-id
node scripts/assets-publish.mjs --manifest-only
```

Update the matching `../linear-memory-language/catalog/designed/problems/room-extensions.json` source hashes and review notes
before syncing. The targeted refresh keeps unrelated room WebPs untouched; the source images and
review registry must be staged with Pad for asset publication.

For the corrected Graphs intro and String catalog art, render the tracked images in
`../linear-memory-language/catalog/source-corrections` before refreshing the manifest. The command recreates their WebP,
GIF, and MP4 variants plus the String character and city-room images in ignored
`../linear-memory-language/catalog/generated`; it requires `ffmpeg`:

```bash
npm run assets:render-corrections
npm run assets:manifest
```

Problem Memory Room art comes from `../linear-memory-language/catalog/designed`. Rendered images stay gitignored and
publish to the catalog worker. Run
`node scripts/sync-designed-memory-rooms.mjs --strict`
to include every approved source image. Local alternate PNGs absent from the published selection
policy remain drafts; after visual review, add an exact source with
`--approve-alternate=problems/<setting>/<kit>/<item-id>/variants/<name>.png` and stage its PNG.
The pinned Big O City release remains the baseline for its published room keys. A newer Learn
selection passes `npm run check:big-o-city-release` only when its primary painting matches an
approved review and its unchanged historical rooms retain their pinned keys.
`npm run big-o-city:import` pins `../linear-memory-language` at HEAD (`-- --commit <sha>` pins another
commit) and also writes the grammar the Big O City module serves,
`web/public/erp-apps/big-o-city/content/memory-language/grammar.md`; the check rejects a served
grammar that differs from the pin. The city's room index, `web/public/erp-apps/big-o-city/data/rooms.json`,
is Learn's own: after the problem-room selection changes, run
`node web/scripts/generators/build-big-o-city-rooms.mjs` and commit it. Its `--check` fails when the
index drifts from the selection or names a painting `catalog-manifest.json` does not hold.
The authored depth rooms use the exact PNG selection in
`../linear-memory-language/catalog/designed/depth-room-preview-sources.json`. `npm run assets:publish -- --dry-run`
checks their source hashes and CDN inventory; `npm run assets:publish` uploads those selected
paintings under `/catalog/memory-room-previews/`. Unlisted concept candidates stay local.
The source PNGs live in `../linear-memory-language/assets/memory-scene-previews/`, outside the Learn
deploy context, so shipped rooms load the hashed CDN objects while the local Vite server serves
the same selected PNGs from the sibling.
The catalog manifest retains other R2-only assets, but removes superseded preview paths when
the hash-locked selection changes.
Intentional room deletions belong in
`../linear-memory-language/catalog/designed/problems/retired-room-images.json`; remove the matching source image and review
metadata, then sync and verify that each problem still has a published room. Run `node scripts/assets-publish.mjs`
to upload and verify the catalog objects before deploying Learn. Run
`npm --prefix web run export-memory-room-book` to refresh the backend's embedded room catalog,
then `npm --prefix web run export-memory-room-specs-sql` to bind each image to its problem.
Check both generated outputs before deploying the backend.
The sync checks that every problem image has exactly one gallery entry. Railway's Learn build
also checks that every published room object is available through the catalog worker.
For the 29 reviewed Arrays scene-texture paintings, `../linear-memory-language/catalog/designed/problems/scene-texture-promotions.json`
locks each selected room to its reviewed source PNG. Run `npm run assets:promote-reviewed-room-images`,
then `npm run assets:manifest` and `npm run check:reviewed-room-images` before publishing.
The promotion retains each room ID and logical path while updating the selected painting's
content hash; source PNGs must be staged with the manifest.
For the 30 approved Design paintings, the `v2.15` entries in
`../linear-memory-language/catalog/designed/problems/visual-cue-reviews.json` select the reviewed PNG and prompt
under each problem's `variants/` directory. Run `npm run assets:sync-designed-rooms`,
then `npm run assets:manifest` and `npm run check:designed-rooms` before publishing.
The selected visual-cue room IDs and logical paths remain stable while their content hashes change.
Design plates and the LRU alternate without measured cue positions remain visibly labeled
"Dots approximate" in the reader until their exact revisions are annotated.
For targeted reference-code checks without rewriting runner cases, use
`vite-node scripts/generators/generate-runner-cases.mts -- --verify-go <ids>` from `web`;
`--verify <ids>` and `--verify-java <ids>` check the other ports.
Optional room motion uses an MP4 beside its published WebP at the same logical stem under
`../linear-memory-language/catalog/generated/memory-scenes`; the catalog publisher keeps motion only for published rooms.
Keep the reference image, generation prompt, and result with the designed source in
`variants/video/`. The learner sees the still until pressing Play, including after changing rooms.
Unsorted Two Sum's catalog room is its reviewed scene-texture parent; optional motion shares that
room's logical stem. Learn shows published Scene Book rooms instead of catalog plates for the eight
linked Two Sum family problems (`web/src/content/memoryRooms/sceneBookMemoryRoomVariants.ts` and
`publishedFamilyMemoryRoomVariants.ts`, art in `web/public/assets/scene-book/`). Two Sum II keeps its reviewed `visual-cue-edit-1` room as
the default and has two additional video rooms. The added plates use the same worked
examples and retain their own asset keys and measured decode placements.
The eight Graph Workshop Scene Book plates are hash-locked in
`../linear-memory-language/catalog/designed/graph-workshop-scene-book-sources.json`. Run
`npm run assets:publish -- --only-prefix=scene-book/` after refreshing the manifest
before deploying Learn; their selected URLs resolve through the same-origin
`/catalog/scene-book/` CDN route. Keep the source WebPs in `public/assets/scene-book/`
for local review and match each source hash to the selection file when replacing a plate.
`npm run assets:publish -- --dry-run` previews local manifest changes and checks the catalog Worker
without writing generated manifests or uploading objects.
The normal publisher writes generated manifests only after the complete R2 upload and origin proof
succeed; `npm run assets:manifest` remains an explicit local manifest refresh without upload.

The Video Studio Memory Rooms designer imports catalog rooms, depth previews, and local Scene Book
art. Applying a catalog design writes a content-hashed preview under
`web/public/assets/memory-room-designer/` and records it in
`packages/shared/src/assets/memory-room-local-overrides.json`. Learn uses these previews only in
development; the catalog manifest and deployed room URL remain unchanged. To release a design,
review the rendered image against its room's authored source and selection policy, promote it through
that asset family's existing source workflow, then run the normal catalog publisher and checks above.
Local-only art is updated at its source path with a backup in Video Studio's ignored designer data.

## Memory Language historical book and private authoring review

The retained v2.18 book uses the [historical authored chapters](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-language-book.md),
[12 tested Go examples](../web/scripts/book/examples.go), the generated grammar and the
same illustrated cipher catalog as the website. The
[book exporter](../web/scripts/generators/build-memory-language-book.mts) produces the PDF,
cover, standalone SVG diagrams, integrity manifest and small UI metadata module in one operation.
The historical edition credits Ahmed Abdelmaaboud on its cover, page footers and PDF metadata.
Its former public download is blocked and excluded from Learn's production `dist` output. New
authoring revisions use dated files and keep prior artifacts intact.

The complete rules reference renders every section of the canonical
[grammar](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar.md), with short orientation summaries from
[rule summaries](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-language-rule-summaries.json). Generation validates
every source text leaf against the extracted PDF, including nested lists, table cells, templates
and QA checks. The manifest records the grammar digest, section and leaf counts, and reference page
range; the normal drift check rejects stale or incomplete reference metadata.

The current authoring rulebook is the [v3.1 causal grammar](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar-v3-human-inference.md).
`node scripts/sync-memory-language-review-2026-10-24.mjs` packages that source, the retained
v2.19 grammar, historical book manuscript, three dated test specs, and the review galleries under
`../linear-private/linear-bits/backend/private/memory-language/review-2026-10-24/`. The API serves those files only after a
fresh owner/content-admin check; the frontend fetches them from the Content → Memory → Language
review tab. Run the sync script with `--check` before shipping. No rule text or v2 test art belongs
in Learn's `public/` or `dist/`.

For historical book validation, run from the repository root:

```bash
python3 -m pip install -r web/scripts/book/requirements.txt
go test -gcflags=-lang=go1.23 web/scripts/book/examples.go web/scripts/book/examples_test.go
python3 -m unittest discover -s web/scripts/book -p 'test_book_diagrams.py'
npm --prefix web run check-memory-language-book
```

`check:generated` (and so `make check`) runs the same book check. The production build does not:
the book never ships, so the hub's upload leaves it out and `postbuild` only verifies that no
private book file or authoring marker reached `dist/`.

Set `MEMORY_LANGUAGE_BOOK_PYTHON` to an alternative Python executable when needed. The renderer uses
bundled Excalifont handwriting and readable monospace code, so it needs no system fonts or asset
workstation. The committed TrueType font requires no font conversion dependency at build time.
The committed historical artifact is checked for source, illustration, PDF, cover, and diagram
integrity. A future revised book must use a dated output path, preserve the historical files, and
remain behind the admin gate. Render that new PDF with Poppler and review every page before release.

### Private problem review book

Problem Memory Rooms is an admin-only download in Content Studio's Memory Rooms panel.
The API serves `/api/admin/books/problem-memory-rooms.pdf` only to the platform owner or an admin
with Content Studio view access; guests, learners, support, editors and impersonated sessions are
refused. Every request, including HEAD, range and conditional requests, rechecks the session.
Responses use `private, no-store` and disable indexing.

Keep this PDF out of Learn's `public/` and `dist/`, public asset storage and public download metadata.
The backend ships its losslessly compressed private artifact from
`../linear-private/linear-bits/backend/private/books/problem-memory-rooms.pdf.gz`; its Docker image expands it outside
the public web root. Local API runs can point `PROBLEM_MEMORY_ROOMS_PDF` at the reviewed author PDF.
Replacing the private artifact requires a freshly reviewed PDF; do not expose an object-store URL
or add a public static alias as a download shortcut.

After reviewing a replacement author edition, package it from the repository root:

```bash
gzip -n -9 -c output/pdf/problem-memory-rooms-ahmed-abdelmaaboud.pdf > ../linear-private/linear-bits/backend/private/books/problem-memory-rooms.pdf.gz
```

## Native learning app

The standalone mobile apps live under `apps/` in the sibling `linear-mobile` repository (`apps/linear-learn`, `apps/linear-erp`, and `apps/drive-companion`). Each app's Expo config
declares its own iOS and Android identifiers and brand icons; change identifiers
before registering store apps if the developer accounts already reserve different ones.

```bash
npm --prefix ../linear-mobile run export
```

This exports platform JavaScript/Hermes bundles into each app's ignored `dist/` folder (`../linear-mobile/apps/<id>/dist/`); it is not an
installable APK, AAB, or IPA. The build profiles in each app's `eas.json` define a
development client, internal preview APK, and production builds. Set the matching Expo environment's
`EXPO_PUBLIC_API_URL` (for `linear-learn`) or `EXPO_PUBLIC_ERP_API_URL` (for `linear-erp`) and any [native app overrides](DEVELOPMENT.md#native-ios-and-android-app).
After connecting the intended Expo project and developer signing accounts, run from `../linear-mobile/apps/linear-learn/` or `../linear-mobile/apps/linear-erp/`.

```bash
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
```

The mobile repository's Expo pre-install hook prepares a pinned sparse checkout of the shared Learn and ERP
sources for isolated builds. The source repository is private, so a cloud build needs a read-only GitHub
credential in its `LINEARBITS_SOURCE_TOKEN` secret. See "Device and store builds" in
`../linear-mobile/README.md` for the local build path.

Cloud build, account/project registration, signing, store submission, and distribution are separate
release actions. Building this client does not deploy or change the Learn website.

Native dependencies are linked when the native binary is built. After adding `expo-file-system`,
`expo-sharing`, or another native module, rebuild and reinstall the development client on each
platform before testing the affected feature. Fast Refresh and Hermes bundle export do not add
those native modules to an older installed app. Keep the generated `ios/` and `android/` projects
out of source edits; configuration and dependencies are owned by the Expo project.

Native Google/GitHub sign-in requires the `auth_native_exchange_codes` table (`003_identity_and_access.sql`) and the matching
API release. Apply the canonical migrations before running the updated OAuth handlers; capability
metadata keeps older servers from offering native sign-in. The same API release adds checkpoint
version checks before saving attempts. Validate these flows against the released backend before
distributing a mobile build.

Native token unlocks require the API version that advertises `price_confirmation` and enforces
`expected_cost` on lasting-access purchases. Older API versions keep native spending disabled;
deploy and verify the compatible backend before accepting the real-account unlock flow.

Native Recall Dojo requires the backend release containing the authenticated
`/api/learning/recall-dojo/{problemId}` content, grade, and unlock routes plus the embedded canonical
definitions. Shipping a mobile bundle alone does not enable this API. Verify published problem
access, the independent Dojo grant, server grading, and saved stages against that release before
real-account acceptance.

The generators that write native data (`export-recall-dojos`, `export-native-image-quizzes`,
`export-tech-skills`) write into `../linear-mobile/apps/linear-learn` only when that checkout sits beside this
one. From a worktree or any other location, set `LINEARBITS_MOBILE_LEARN_ROOT` to `linear-mobile` or `linear-mobile/apps/linear-learn`;
a value that does not point at the app is an error. Without a checkout the native file is skipped, the
command says so, and the check covers only the outputs in this repository.
`make -C ../linear-mobile check-generated` runs the same checks from the app's side.

Regenerate both Recall Dojo outputs from the existing canonical web seeds and builder:

```bash
npm --prefix web run export-recall-dojos
npm --prefix web run check-recall-dojos
```

Commit the server-only [`recall_dojos.json`](../backend/internal/domains/learning/learning/recall_dojos.json) with its
sources here, and commit the regenerated `../linear-mobile/apps/linear-learn/src/data/recallDojoPluginIds.ts`
in the `linear-mobile` repository.
The native output contains only eligibility IDs; never copy the server definition/answer payload
into the app. The deterministic check is also registered in `check:generated`. This feature adds no
native dependency, but it still requires compatible API deployment and installed-device acceptance.

Generate the public data-structure picture quizzes from the website's mobile quiz builder and asset
catalog whenever those sources change:

```bash
npm --prefix web run export-native-image-quizzes
npm --prefix web run check-native-image-quizzes
```

Commit the regenerated `../linear-mobile/apps/linear-learn/src/data/dataStructureImageQuizzes.ts` in the
`linear-mobile` repository alongside the source change here. These public recognition questions
include their local feedback and use hashed catalog artwork paths. The native client resolves them
against its public web origin.
The check participates in `check:generated`. The native app needs a new bundle after the generated
questions change.

## Build profiles

`LINEARBITS_PROFILE` says what the API links, and every backend Make target
builds with its tags:

| Profile | Go tags | Needs |
|---|---|---|
| `full` | `erp_embedded ext_study_journal jobs_embedded` | `../linear-erp` and `../linear-job` at their pins (`node scripts/workspace/sync-workspace.mjs`) |
| `oss` | `no_erp ext_study_journal no_jobs` | this repository alone |

Source exports omit both sibling dependencies from `backend/go.mod`. They use
`oss` even when both checkouts are present for the web build. Requesting
`full` in a source export fails before compilation.

In the host repository, the default is `full` with both siblings and `oss` with
neither. With only one, `make` requires an explicit `oss` profile or the missing
checkout. CI's `backend-unit` job runs `full`. Its `backend-oss` job
checks out this repository alone and builds, vets and tests `oss`:

```bash
LINEARBITS_PROFILE=oss make backend-build backend-vet backend-test
```

## Unified backend image

The root `Dockerfile` compiles the unified Pad + embedded Linear ERP + embedded Linear Jobs server (`/app/server`) and migration binary (`/app/migrate` from `backend/cmd/migrate`). It also copies `../linear-erp/backend/db/seed`, `../linear-erp/backend/docs/swagger`, and `../linear-erp/backend/docs/api` under `/app/erp/`, and the migration tree (`backend/db/migrations`) to `/app/db/migrations` with `MIGRATIONS_DIR=/app/db/migrations` for `/app/migrate` (`backend/shared/migrate`). Locally, build the binaries with `make backend-build` or `go -C backend build -tags "erp_embedded ext_study_journal jobs_embedded" ./cmd/server ./cmd/migrate`.

## Preview

```bash
make preview
```

Preview validates the built SPA locally. It does not prove Railway variables, Cloudflare behavior,
external services, authentication, or persistence.
