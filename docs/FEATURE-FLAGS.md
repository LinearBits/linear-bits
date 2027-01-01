# Feature flags

Release control for Linear Bits: one operator kill switch per product surface,
stored in Postgres, changed from `/admin/flags`, and enforced on both sides of
the wire. Paths below are relative to `web/` unless they start with
`internal/`, which means `backend/`. Run the `npm run` commands in `web/`, or add `--prefix web` after `npm` at the repository root. Policy that belongs to one feature (route
tables, worked examples) lives in a README beside its code, indexed under
[Feature policies](#feature-policies).

A release flag is **not** an entitlement and **not** an experiment. Keep the
three apart:

| | Release flag | Entitlement | Experiment |
|---|---|---|---|
| Source of truth | `src/lib/featureFlags.ts` → generated Go catalog | `plan_prices` / `plan_features` in Postgres | PostHog |
| Scope | everyone at once | one account | one visitor, randomised |
| Controlled by | an operator, in the admin console | billing | the experiment config |
| Answers | "is this surface open at all?" | "has this person paid for it?" | "which variant do they see?" |
| Code | `useFeatureFlag('scenes')` | `usePremiumFeature(PROBLEM_SCENES)` | `getFeatureFlag()` in `src/lib/analytics/posthogClient.ts` |

A flag sits **above** an entitlement: `memorization` off means nobody gets
spaced review, subscriber or not. The two axes cross without touching: the
`memory_rooms` *flag* says whether the rooms are open at all, the catalog
verdict whether this viewer may walk one
([example](../backend/internal/platform/featureflags/README.md#flags-and-entitlements-the-memory-rooms)).

Sharing a *word* between a flag and an entitlement is fine and deliberate
(`memorization` and `debug_trace` are both). Never share a key between a flag
and a PostHog experiment: the two systems would answer the same question with
different authorities, so `src/lib/featureFlags.invariants.test.ts` holds flags
to snake_case and experiments to kebab-case so a collision cannot be spelled.

`VITE_*` toggles (`src/lib/env.ts`, `src/surfaces/collaboration/canvas/layout/layoutAlgorithms.ts`)
are a fourth thing: build-time engineering switches, baked into the bundle,
never operator-facing. Nothing enforces that boundary today — treat it as a
review rule, not a gate, and do not add product gates there.

## Adding a flag

1. Add one literal to `FEATURE_FLAGS` in `src/lib/featureFlags.ts`.
2. `npm run build-feature-flags` — writes the Go catalog and the JSON contract.
3. Gate the surface (any combination):
   - a component: `<FeatureGate flags={['your_flag']}>…</FeatureGate>`
   - a route: set `flags` in the page's `<id>.route.ts` and run
     `npm run build:route-manifest`;
     `ROUTE_DEFS`, `ROUTE_FLAG_GATES` and the page's SEO rows read it
   - a nav entry: list its id in the declaration's `nav.items` (generated into
     `NAV_ITEM_ROUTE`); it takes the route's gate
   - code outside React: register a mirror in `src/shell/config/flagMirrors.ts`
   - the Go API: `featureflags.Enabled(ctx, gate, featureflags.YourFlag)`, on
     each route you decide to close — see **Where a flag is enforced** below.
4. **If you gated the Go API, wire the handler** — this is a hard requirement,
   not bookkeeping. A handler gating for the first time needs
   `SetFeatureGate(featureflags.Gate)` storing into a field named `flags`. A
   handler that is a core module (`internal/app/core_modules.go`) is then wired
   automatically; a background worker needs a line in
   `Service.featureGatedHandlers()` (`internal/app/service_gates.go`). Unwired,
   it answers from the catalog default forever, so `verifyFeatureGates` refuses
   to boot ([handler rules](../backend/internal/platform/featureflags/README.md#handler-rules)).
5. `npm run build-flag-impact` — refreshes what the console shows before a flip.
6. `npm run check:flags`.

Nothing else. Defaults, the closed `FeatureFlagKey` union, dependency
resolution, the admin catalog, and both `--check` gates are all derived.
A **new learner page** is more than a flag. Declare it in one `<id>.route.ts` — see
[Add a top-level page](EXTENDING.md#add-a-top-level-page) — with its `flags`, `nav.items` and
`seo`, so `check:flag-invariants` stays closed.

**Every major surface ships with its own switch, on by default** (`ga`,
`defaultOn: true`, `failureMode: 'open'`), gated at its chokepoint, so an
operator can suspend one misbehaving feature without a deploy and without taking
Learn down with it; a server-side capability that costs money or writes durable
state also closes its API ([chokepoints, and the core that rides `learn` alone](../backend/internal/platform/featureflags/README.md#every-major-surface-ships-with-its-own-switch)).

## The definition

```ts
scenes: flag({
  label: 'Problem scenes',
  description: 'Scene Book, memory-scene previews, and scene navigation.',
  defaultOn: true,
  group: 'learning',        // admin console grouping
  dependencies: ['learn'],  // must all be effective for this to be
  lifecycle: 'ga',          // ga | preview | development | external
  buildAvailability: 'all', // 'development' keeps the chunk out of prod builds
  app: 'learn',             // which product owns the surface
  enforcement: 'client_server', // where the gate is actually applied
  failureMode: 'closed',    // what happens when the value cannot be read
  derived: false,           // backed by a server capability (kill-switch only)
}),
```

**`dependencies` must cover the route, and must be real.** If a route enforces
`['learn', 'memory_rooms']`, `memory_rooms` has to depend on `learn`, or the
admin console evaluates the surface flag alone, reports "Effective on", and the
page still answers "unavailable"; `check:flag-invariants` holds every gate to
exactly one surface flag whose dependency closure covers the rest, and a typo'd
key throws by name at the first import of the registry. The inverse is broken
quietly: **do not declare a dependency that is not real.** A dependency says the
child cannot function without the parent, and every route gate, nav gate and
console impact preview inherits it, so `memory_rooms` deliberately does **not**
depend on `scenes` — the Memory House has to survive a Scene Book takedown.

**`failureMode` is a real decision.** `closed` takes the surface down whenever
the value cannot be read — the right answer for anything unsafe without server
enforcement (checkout, premium reads, the trusted-run judge). `open` keeps it up
— the right answer for read-mostly learner surfaces whose own endpoints gate
independently, and the only safe answer for anything in `sitemap.xml`, since a
fail-closed public page becomes a crawler 404 on the next database hiccup. It
moves exactly two outage paths and has nothing to do with a handler that was
never handed a gate ([what it moves](../backend/internal/platform/featureflags/README.md#what-failuremode-moves)).
`interview`, `memory_rooms` and `scenes` deliberately fail open
([interview](../backend/internal/domains/career/interview/README.md#why-interview-fails-open),
[memory rooms and scenes](../backend/internal/platform/featureflags/README.md#memory_rooms-and-scenes-fail-open));
`billing` stays `'closed'`: a checkout without a trusted price book is unsafe.

**`derived: true`** means a server capability decides (a configured secret, a
reachable runtime). An operator can only ever kill one; turning it "on" in the
console clears the override and lets the capability decide.

**`lifecycle` and `defaultOn` are one statement, not two.** A `ga` flag ships
`defaultOn: true`: "shipped" is a claim about what a learner with no override
sees, and a `ga` flag defaulting off is dark for everyone while the registry
says otherwise. The sole exception is `derived: true`, because the capability —
not `DefaultEnabled` — sets the value on the server
(`internal/platform/featureflags/service.go`), which is why `run_attestation` is `ga` and
`defaultOn: false` on purpose. `preview` is the mirror and ships
`defaultOn: false`: a preview flag defaulting on is GA by accident.
`check:flag-invariants` holds the pair; it was added after `mind_maps` spent two
weeks as `ga` + `defaultOn: false`.

## How a value gets to a learner

```
src/lib/featureFlags.ts               registry, authored
  └─ build-feature-flags.mts
       ├─ internal/platform/featureflags/catalog.json          the contract
       │    (embedded by contract_test.go, which proves the pair agrees
       │     without needing a linear-bits checkout)
       └─ internal/platform/featureflags/catalog_generated.go  Key consts + definitions
            └─ featureflags.Service      defaults → overrides → capability
                                         → failure mode → dependencies
                 ├─ GET /api/config/site   featureFlags: effective values
                 │    └─ SiteConfigProvider → useFeatureFlag / FeatureGate
                 │                          → publishFlagMirrors (non-React)
                 └─ featureflags.Enabled(...)  server-side enforcement
```

`/api/config/site` is public, so it carries only the flags a learner build
reads — no undefined key, no `enforcement: 'server'` flag, and from a production
API no `buildAvailability: 'development'` flag (`publicFeatureFlags` in
`internal/domains/admin/admin/site_config_flags.go`). Every other flag ships,
kill switches included, since an omitted flag falls back to its registry
default ([detail](../backend/internal/platform/featureflags/README.md#what-apiconfigsite-publishes)).

The client re-runs its own resolution over the values it receives, so
`buildAvailability` and dependencies are honoured even if the server disagrees.
When the config fetch settles without ever reaching the server — or a `200`
body is empty or unparsable, which is a transport failure, not a config —
`configTrusted` stays false and fail-closed flags resolve off, matching what
the API does when its own override store is unreadable.
`PUT /api/admin/config/site` rejects `featureFlags` outright; the one write path
is `PATCH /api/admin/feature-flags`.

## Where a flag is enforced

**Server enforcement is per route, not per flag.** There is no middleware that
takes a product down; `enforcement: 'client_server'` means *some* handlers in
that product ask the gate, and which ones is a decision somebody made
deliberately. A flag is only as strong as the routes that call
`featureflags.Enabled` — and a route added later to a gated package is ungated
until someone gates it. The rules ([inventory](../backend/internal/platform/featureflags/README.md#release-policy-inventory)):

- **Write the policy down** as a commented allow-list next to `Register`, naming
  each route and the side it is on: a table to read, not a pattern to infer.
- **Pin it with a release test** that asserts the *discriminator* — the status,
  the `Retry-After`, and the refusal body together — beside an enabled control.
  The strongest form reads the routes out of `Register`'s AST, so a new route
  cannot join the surface without a recorded decision.
- **Drain, do not lock out.** What *starts* something new closes; reads,
  records of what already happened, and de-escalations stay open. A refusal is
  `503` + `Retry-After: 60` + `"feature temporarily unavailable"`. A takedown
  for the content itself (`memory_rooms`) closes reads too.
- **Never write `if h.flags != nil` around `featureflags.Enabled`**: a nil gate
  returns the shipped default, and the wrapper skips the check entirely.
- **Read the verdict on the request goroutine**; hand detached work a bool.
- **Wire every handler that owns a flag**: `verifyFeatureGates` refuses to boot
  on a nil gate, and `internal/app/feature_gate_wiring_test.go` asserts it in CI.

## Feature policies

| Flags | Policy | Lives in |
|---|---|---|
| `interview` | drain across four packages; why it fails open | [interview README](../backend/internal/domains/career/interview/README.md) |
| `billing` | the freeze that buys a Stripe object | [billing README](../backend/internal/domains/commerce/billing/README.md) |
| `code_runner`, `token_unlocks`, `coaching`, `study_canvas`, `credentials`, `certifications`, `signups` | capability-switch drain tables | [featureflags README](../backend/internal/platform/featureflags/README.md#drain-tables-for-the-capability-switches) |
| `memory_rooms`; `ai_coach`, `ai_coach_customers` | content takedown (reads close too); AI Coach access | [featureflags README](../backend/internal/platform/featureflags/README.md#learning) |
| any client-gated flag | `FeatureGate`, the palette and `ErrorBoundary` before settle; the config retry ladder | [web/src/lib/featureFlags/README.md](../web/src/lib/featureFlags/README.md) |
| `tech` | `/learn/tech` launch checklist | [web/src/lib/seo/README.md](../web/src/lib/seo/README.md) |
| `tech` | while it is off, each résumé upload also explains common tools, a longer AI reply | [Jobs: Reading an upload](../../linear-job/docs/ARCHITECTURE.md#reading-an-upload) |

### Jobs module flags

`jobs` gates all of Jobs through one guarded router (the one exception to
per-route gating); `jobs_customers` opens it beyond the admin preview. Each major
part of Jobs has its own flag in the **Jobs** group of `/admin/flags`; all ship
on, depend on `jobs`, and can only narrow it ([pages, API prefixes and paused loops](../backend/shared/jobcontract/README.md#jobs-module-flags)).

### Embedded ERP flags

`erp` (`ga`, `derived: true`) and `erp_self_serve_workspaces` (`ga`, `defaultOn: true`) are
fail-closed `client_server` switches for the embedded Linear ERP runtime
([routes](../backend/shared/erpcontract/README.md)).

## The propagation window

An operator flipping a switch in `/admin/flags` should know when it lands. Two
independent hops, each bounded on the happy path:

| Hop | Worst case | Mechanism |
|---|---|---|
| Console → every API node | **~2 seconds** | the writing node calls `Invalidate()` on commit; a Postgres trigger on the override table fires `pg_notify('feature_flags_changed')` and every node's `LISTEN` loop invalidates on it. If a NOTIFY is ever lost, the 2s snapshot cache TTL closes the gap anyway. |
| API → an already-open browser tab | **60 seconds** after the tab next becomes visible, or **5 minutes** while it stays in the foreground | `SiteConfigProvider` re-reads `/api/config/site` on `visibilitychange`/`online` when the last success is older than `CONFIG_STALE_AFTER_MS` (60s), plus a `CONFIG_POLL_MS` (5 min) interval that skips hidden tabs. |

A fresh page load is immediate — it fetches the config on mount. Both numbers
assume the read **succeeds**; a failing read is paced by its own
[backoff ladder](../web/src/lib/featureFlags/README.md#the-config-retry-ladder).

Those two numbers are the whole guarantee, and the tab-side one is not cosmetic.
For every `enforcement: 'client'` flag — `articles`, `notebook_skin`, `mobile`, `dojo`,
`mind_maps`, `pattern_verse`, `memory_alphabet`, `memory_language`,
`interview_canvas`, `debug_trace`, `experiments`, `animation_hub`,
`scratch`, `learning_analytics`, `rooms_studio`, `scribble_explainers`,
`animation_replay`, `similar_problems`, `problem_marks`, `content_reactions`,
`typealong`, `learn_tour`, `interview_setup`, `global_search`, `narration`,
`resume_studio`, and `referrals` — the open tab is the *only*
enforcement point. The non-React mirrors ride the same refresh, so they move on
the same schedule. (`games` is also client-enforced, but its consumer is the
separate games app reading the same site config, on its own copy of this cycle.)

`CLIENT_ENFORCED_FLAGS` in `src/lib/featureFlags.invariants.test.ts`
[parses this paragraph](../web/src/lib/featureFlags/README.md#why-the-client-enforced-list-is-parsed):
the sentence beginning "For every `enforcement: 'client'` flag" is the marker,
the list is the em-dash aside right after it, keys stay in backticks, and
`games` keeps a backticked mention here; rewording or unwrapping either breaks
the assertion. Update both together.

The polling is cheap by construction: `refresh()` de-dupes concurrent calls, and
the handler answers `Cache-Control: no-cache, must-revalidate` with an ETag, so
steady state is a 304.

## Known asymmetries

Two places where the two sides of the wire deliberately do not agree. Both are
decisions, not drift, and neither is reported by the registry-drift panel.

**`buildAvailability` is a client-side decision.** Two flags are not `'all'`:
`experiments` and `animation_hub` are `'development'`. `buildSnapshot` never reads the field: the
server has no idea which build the caller runs. So `/api/config/site` can
publish `experiments: true` to a production client whose `featureFlagDecision`
hard-blocks it before looking at anything stored; the console says **"Not in
this build"** ([detail](../web/src/surfaces/platform/admin/modules/flags/README.md#buildavailability-in-the-console)).

**`interview`, `memory_rooms`, and `scenes` fail open** (see `failureMode`): a
config outage leaves interviews serving and Memory and Scene Book chrome up.

## The admin module

`/admin/flags` (Settings group in the console sidebar). **Authorization is the
Flags module** — `CanViewFeatureFlags()` to read, `CanManageFeatureFlags()` to
`PATCH` — never "full admin", Site Config or the Database module. Its panels
(Switchboard, Staged changes, Fleet status, Change history, Registry drift),
409-on-conflict publishing and reset tombstones are described in the
[Flags module README](../web/src/surfaces/platform/admin/modules/flags/README.md#the-adminflags-console).

## Turning a flag on is not always a launch

The SEO artifacts (`npm run build-seo-assets`) and the production path
allowlist (`npm run build:route-manifest`) are generated at **build time from
the shipped defaults** in `src/lib/featureFlags.ts`, not from the live config:
**flipping a switch in the console can make a page reachable, but only a
regeneration and a redeploy can advertise it.** The flag's detail sheet says so
with an "Impact when on" count ([artifacts](../web/src/lib/seo/README.md#generated-artifacts),
[counts](../web/src/lib/featureFlags/README.md#the-impact-map-counts-it-does-not-enumerate)).
`/learn/tech` is deliberately not crawlable; making it so is a
[checklist, not a toggle](../web/src/lib/seo/README.md#learntech-is-deliberately-not-a-public-crawlable-surface).

## Gates

| Command | Asserts |
|---|---|
| `npm run check-feature-flags` | the Go catalog and contract match the TS registry |
| `npm run check-flag-impact` | the generated impact map is current |
| `npm run check:flag-invariants` (runs `featureFlags.test.ts`, `featureFlags.invariants.test.ts`, `siteConfig.test.ts` and `seo/routes.seoFlags.test.ts` from `src/lib/`) | one surface flag per route gate, and its closure covers the gate; every declared nav gate is actually asked for; every flag key appears beside a real flag read or in a gate table; **every registered mirror — keyed by the mirror, not by its flag — moves its own module store, matched both ways so one mirror cannot cover for a sibling sharing its key**; every inline action-only nav gate is registered in `NAV_ACTION_GATES` and matches the source id-for-id and flag-for-flag (the `feedback` row has no route, so its gate was written inline, and inline meant unwatched); the client-enforced flag list this document prints in § "The propagation window" equals the registry's `enforcement: 'client'` rows — that prose is parsed, not merely read; every `npm run` command this document names exists; every flag ships as the lifecycle it claims — a `ga` flag defaults on unless it is `derived`, a `preview` flag defaults off, with mutated-registry positive controls and a per-branch non-vacuity count; flag and experiment namespaces cannot collide |
| `npm run check:flags` | the three `npm run` checks above, in order |
| `src/lib/seo/routes.seoFlags.test.ts` (runs inside `check:flag-invariants`) | each SEO row declares exactly its route's `requiredFlags`; a route is advertised iff its whole dependency closure ships reachable; no advertised or emitted route depends on a default-off, preview-only or fail-closed flag, except the reviewed `/pricing`; the emitted families are pinned ([detail](../web/src/lib/seo/README.md#what-routesseoflagstestts-asserts)) |
| `go test ./internal/platform/featureflags/` (from `backend/`) | the generated Go matches the embedded contract, and every definition reaches the effective flag map the config routes serve |
| `go test ./internal/domains/admin/admin/ -run 'PublicFeatureFlags\|ClientReadsFlag\|PublicSiteConfig'` (from `backend/`) | `/api/config/site` publishes exactly the client-read flags (no unknown, server-enforced or, in production, development-build key), every client-read flag included; the admin config keeps all of them |
| `go test ./internal/domains/{career/{interview,calendly},collab/collab,commerce/billing,enterprise/feedback,identity/{auth,profile},learning/{credential,learning,certifications,prep,techskills,orbit,problemcanvas,reminders}}/` (from `backend/`) | all fifteen gated packages' release assertions. Twelve live in a `release_flags_test.go`; `internal/domains/learning/techskills` asserts in `categories_api_test.go`, `internal/domains/learning/reminders` in `reviewdigest_api_test.go` / `reviewdigest_test.go`, and `internal/domains/identity/auth` in `signups_release_test.go`, which is why all three are in the brace expansion even though they have no file by that name. Three are the strongest form and require every route to be either 503 under the closed gate or named in an allow-list with a reason ([inventory](../backend/internal/platform/featureflags/README.md#release-policy-inventory)) |
| `go test ./internal/app/` (from `backend/`) | `feature_gate_wiring_test.go`: every `Service` field whose handler accepts a feature gate is reached by `featureGatedHandlers()` (through its core module entry or as a listed worker) and actually holds the process gate. `core_modules_test.go` separately requires every route handler on `Service` to be a core module. Needs no database, so the boot-time `verifyFeatureGates` check is also a CI check. |

The invariant scans read source with comments stripped, so a gate that has been
commented out cannot pass for a gate that exists. `build-feature-flags` writes the generated
catalog into `backend/internal/platform/featureflags/`; `check:generated` in
this repo covers that pair because the Learn API lives here.

## Why the guards exist

Each guard above answers a failure that shipped: `pattern_verse` on in
TypeScript and off in Go while `sitemap.xml` advertised it; `mind_maps` shipped
`ga` with `defaultOn: false`; a `memory_rooms` key the API had never heard of; an
`interview` kill switch that missed `calendly`, the collab token, `reopen` and
another package's `attest`; a drain that severed live boards; a `billing` test
that passed with the switch deleted; a mirror covered by its sibling. Full
record: [featureflags](../backend/internal/platform/featureflags/README.md#why-the-guards-exist-the-full-record),
[interview](../backend/internal/domains/career/interview/README.md#why-the-tables-exist),
[billing](../backend/internal/domains/commerce/billing/README.md#the-release-test-asserts-the-discriminator).
