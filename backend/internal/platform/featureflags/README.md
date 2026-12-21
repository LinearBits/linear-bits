# Feature flag service

The Go half of the release flags: the generated catalog
(`catalog_generated.go`, `catalog.json`), the resolver (`service.go`) and
`Enabled`. The contract (what a flag is, adding one, the definition,
propagation, gates) is [docs/FEATURE-FLAGS.md](../../../../docs/FEATURE-FLAGS.md).
This file holds the mechanism detail behind it, plus the release policy of the
domains that have no README of their own. Paths are relative to `backend/`
unless they start with `src/`, which means `web/src/`.

## Every major surface ships with its own switch

**Every major surface ships with its own switch, on by default.** The point is
that an operator can suspend one misbehaving feature from `/admin/flags`
without a deploy and without taking Learn down with it, so a new page, dialog
family, or API capability gets a `ga` + `defaultOn: true` + `failureMode:
'open'` flag the day it lands, gated at its chokepoint: the launcher component
every mount site shares (it returns `null` when off — never a dead button), the
lazy host in `App.tsx`, the route, or the one function every call funnels
through (`runCode` and `runOnPiston` for `code_runner`, via a mirror). A
server-side capability that costs money or writes durable state also closes
its API (`client_server`), with the drain table below. What deliberately rides
`learn` alone is the core it would make no sense to keep without: the Library
and workspace, the course map, the public problem gallery, `/start`, the
profile, and `/help`.

## What `/api/config/site` publishes

`/api/config/site` is public, so it carries only the flags a learner build
reads: a key the registry does not define never ships, an `enforcement:
'server'` flag stays on the API, and a production API omits
`buildAvailability: 'development'` flags, which production bundles resolve off
before reading any value (`publicFeatureFlags` in
`internal/domains/admin/admin/site_config_flags.go`). Every other flag ships, kill switches
included: an omitted flag falls back to its registry default, so hiding an
off switch from the client would turn the surface back on. The admin config and
`/api/admin/feature-flags` keep the whole map.

## Handler rules

A handler that gates the Go API must be wired (step 4 of
[Adding a flag](../../../../docs/FEATURE-FLAGS.md#adding-a-flag)).

The reason is that a missing wire does not fail loudly on its own:
`featureflags.Enabled` returns the flag's **catalog default** when the gate
is nil (`internal/platform/featureflags/catalog.go:112-117`), so an unwired handler
answers from `defaultOn` forever — a default-on flag is then permanently on
and its kill switch moves nothing, silently. `verifyFeatureGates`
(`internal/app/service_gates.go`) reflects over `Service`'s own fields at boot
and refuses to start when a field whose type accepts a gate still holds nil,
so the failure is a startup error instead of a dead switch. Adding your
handler there is expected and is part of gating, not a layering violation.

Three implementation rules that the allow-lists depend on:

- **Never write `if h.flags != nil` around `featureflags.Enabled`.** With a nil
  gate the helper consults neither the override store nor the flag's
  `failureMode`; it returns `defaultEffective(key)`
  (`internal/platform/featureflags/catalog.go:85-96` via `catalog.go:112-117`) — the
  flag's shipped `defaultOn`, AND'd over its dependency closure. That is the
  contract wrapping breaks: a default-off preview flag resolves **off** on a
  handler whose gate was forgotten, and `if h.flags != nil` skips the check
  entirely so the surface serves instead. Be clear about what it does *not* buy
  you, because the word "closed" invites the wrong inference: `billing` ships
  `defaultOn: true, failureMode: 'closed'`, so a billing handler reached with a
  nil gate resolves **open**. One of the five fail-closed flags does
  (`billing`). A nil gate is a wiring bug that only happens to fail safe for
  default-off flags — the thing that actually catches it is
  `verifyFeatureGates`, below.
- **Read the verdict on the request goroutine.** `handlePublicReserve`
  (`internal/domains/career/calendly/public_book.go:52-61`) hands the verdict to
  `maybeCreateInterview` (`internal/domains/career/calendly/public_book.go:155-170`), which
  creates the interview session on `context.Background()`; the release verdict
  is captured as a bool on the request and passed in, never re-read from the
  detached context.
- **A handler that owns a flag must be wired, and the wiring is proved.** Each
  one exposes `SetFeatureGate(featureflags.Gate)` storing it in a field named
  `flags`, and reaches `Service.featureGatedHandlers()`
  (`internal/app/service_gates.go`) through its core module entry or, for a
  background worker, its own line there. `verifyFeatureGates`
  (`internal/app/service_gates.go`) then reflects over `Service`'s own fields —
  not over that list — and refuses to boot if any field whose type implements
  the interface still holds a nil gate. Walking the struct is the point: a new
  gate-capable handler fails the day it is added to `Service` without being
  added to the wiring list. This is what turns the nil-gate rule above from a
  review convention into a boot failure; scheduling shipped ungated for exactly
  this reason. `internal/app/feature_gate_wiring_test.go` asserts it without a
  database, so the check runs in CI as well as at boot.

## What `failureMode` moves

**Know exactly what it moves, because it is narrower than it sounds.**
`failureMode` decides a flag's value in exactly one place on each side of the
wire, and both are outage paths:

- Go — `buildSnapshot` (`internal/platform/featureflags/service.go:395`): when the
  override store could not be read, `!storeAvailable && def.FailureMode ==
  FailClosed` forces the flag off with `source: "store_unavailable"`.
- TypeScript — `featureFlagDecision` (`src/lib/featureFlags.ts`): when
  `configTrusted` is false, a `failureMode: 'closed'` flag resolves off.

Nothing else *resolves* on it. The other three places that touch the field only
read it: the admin console displays it (`FlagRow.tsx`, `FlagDetailSheet.tsx` —
which also reports a client/server disagreement on it), and
`src/lib/seo/routes.seoFlags.test.ts` refuses to let a fail-closed flag gate an
advertised route. In particular it has **nothing to do with a handler that was
never handed a gate** — see the nil-gate rule under
[Handler rules](#handler-rules), which is a different mechanism with a different answer.

## Release policy inventory

Server enforcement is per route, not per flag
([Where a flag is enforced](../../../../docs/FEATURE-FLAGS.md#where-a-flag-is-enforced)).
Because of that, a gated package **should** carry its policy as a commented
allow-list next to `Register`, naming each route and the side it is on: a table
to read, not a pattern to infer. Fifteen Go packages call `featureflags.Enabled`
today, and eight of them now have that table above the mux —
`internal/domains/career/interview` (`internal/domains/career/interview/api.go:98`), `internal/domains/career/calendly`
(twice: the public and owner half at `internal/domains/career/calendly/api.go:187`, the
operator console at `internal/domains/career/calendly/admin_api.go:99`), `internal/domains/commerce/billing`
(`internal/domains/commerce/billing/api.go:165`) and `internal/domains/collab/collab`
(`internal/domains/collab/collab/api.go:43`, which is above `Register` rather than on the gate
helper where it used to live, because the policy outgrew two lines). `internal/domains/learning/orbit` carries one on
`Register` (`internal/domains/learning/orbit/api.go`) and it is the simplest shape: every
route closes, reads included, because a social surface is taken down for
what people wrote, not for its writes. `internal/domains/learning/problemcanvas` carries one
on `Register` (`internal/domains/learning/problemcanvas/api.go:56`) for `study_canvas`, and
`internal/domains/identity/auth` one above `Register` for `signups`.
`internal/domains/learning/learning` has tables for **part** of its surface: the twelve memory-room
routes are tabled above `registerMemoryRoomChoiceRoutes`
(`internal/domains/learning/learning/memory_rooms_api.go:48`), with pointer comments on the two
sibling register functions, and `code_runner`, `token_unlocks` and `coaching`
each have one above their register function (`run_token_api.go:72`,
`tokens_api.go:27`, `coaching_api.go:712`) and AI Coach (`api.go`). Three other
flags that package gates (`memorization`, `run_attestation`, `scenes`) still have none.

`internal/domains/learning/credential` keeps a machine-read table in its release test
(`internal/domains/learning/credential/release_flags_test.go:63`): one of its two gated routes
lives in another product's URL space, and the other (`POST /api/credentials`,
on `credentials`) shares a mux with routes that must never close.
`internal/domains/learning/techskills` gained one on
`Register` when the admin panel shipped, because its reads and its writes sit on
opposite sides of the same flag. The remaining four —
`feedback`, `reminders`, `prep`, `profile` — enforce their flags with no
written policy above them.
**Treat that as a known gap, not a finished convention**: write the table when
you next touch one of them, and do not assume a package you are reading has one.

What all fifteen do have is an executable release assertion, which is the half
that cannot rot silently. Twelve carry it in a `release_flags_test.go`
(`internal/domains/learning/learning`'s coaching surface in `coaching_release_flags_test.go`
beside it, which reads its routes out of `registerCoachingRoutes`);
`internal/domains/identity/auth` asserts in `signups_release_test.go`;
`internal/domains/learning/techskills` asserts in
`internal/domains/learning/techskills/categories_api_test.go:82-93`, and
`internal/domains/learning/reminders` in
`internal/domains/learning/reminders/reviewdigest_api_test.go:176` (the route) and
`internal/domains/learning/reminders/reviewdigest_test.go:158` (the worker). Three are the
strongest form, and they parse rather than trust a copied list:
`internal/domains/career/interview` (`internal/domains/career/interview/release_flags_test.go:214`) and
`internal/domains/learning/credential` (`internal/domains/learning/credential/release_flags_test.go:111`) read the
route patterns out of their own `Register`'s AST, so a new route cannot join
either surface without a recorded decision.
`internal/domains/learning/learning/memory_rooms_release_flags_test.go:230` is the third and is
scoped differently: it walks **every** non-test file in the package rather than
one function, keeps the patterns containing `memory-room`, and fails on one that
is in neither side of the allow-list — wider in file scope so a new sibling file
cannot mount a room route unnoticed, narrower in subject because it says nothing
about that package's four other flags. All three fail loudly on a non-literal
pattern rather than contributing nothing, since silent under-discovery is the
failure they exist to prevent. A per-package AST walk is only as wide as the
package it parses, which is exactly why `internal/domains/learning/credential` needed its own —
see [the `interview` drain policy](../../domains/career/interview/README.md#worked-example-the-interview-drain-policy).

## Learning

### Flags and entitlements: the memory rooms

A flag sits **above** an entitlement: `memorization` off means nobody gets
spaced review, subscriber or not. The two axes cross without touching, and the
memory rooms are the clearest example — `GET /api/learn/memory-rooms/{itemId}`
asks the `memory_rooms` *flag* whether the surface is open at all, then the
catalog verdict (guest taste / curated free set / `problem_scenes`) whether
this viewer may walk that room. Killing the `scenes` flag does not close the
rooms. Scene Book itself is flag-only; `problem_scenes` still unlocks the
rest of the Memory House.

### `memory_rooms` and `scenes` fail open

`memory_rooms` and `scenes` are also `failureMode: 'open'`, for a header-shaped
reason rather than a live-session one. The Memory pill and Scene Book sit next
to Library, Practice, and BigO City — all fail-open — and both surfaces can
paint from the published catalog without a config answer. A closed failsafe
impersonated the operator kill switch: `/api/config/site` missed, the chrome
vanished, and a pasted `/learn/memory-rooms` or `/learn/scenes` answered
"unavailable" while the rest of Learn stayed. The kill switches themselves are
unchanged — when the stored value is readable and off, the learner room and
scene routes still 503. What changed is the outage: unread config is not a
takedown. `billing` stays `'closed'`: a checkout without a trusted price book
is unsafe, so Store / Pricing chrome going dark is the remaining default-on
fail-closed surface.

### AI Coach

`ai_coach` is the GA master switch for admins and customers. The separate
`ai_coach_customers` flag (**AI Coach customer access**) is on by default, which
opens the panel, AI generation, the post-solve interviewer review, the quota
offer, and BYOK settings and writes to non-admin accounts. Replies still spend
the plan's `ai_requests` allowance, so Free accounts see the Pro prompt instead
of a hosted reply. A Flags manager can turn it off at `/admin/flags` without a
deploy, leaving the coach to owner/admin roles. Turning the master switch off closes AI Coach for everyone. Both flags fail closed when
configuration is unavailable. Account-owned history reads and deletion of
saved replies or keys stay available after access closes; history reads still
enforce item access. The learner preference also starts on
when browser storage is readable and can be turned off. Blocked storage
starts off until the learner enables it for that session. No request is sent until
the learner chooses a coach action. Metered access remains separate. No plan grants `unlimited_ai`,
so the flag alone does not promise unlimited replies.

### Worked example: the `memory_rooms` takedown

A drain is not the only shape a kill switch has, and copying the interview table
onto this one would be wrong. An operator reaches for `memory_rooms` because of
the **content itself** — bad, leaked or wrong room art — so here **reads close
too**: a read that keeps serving the plates defeats the switch. What stays up is
the operator's own review desk, which is how the takedown gets finished and
undone. This table is the flag-off path. `failureMode` is `'open'`: an unread
config must not impersonate this takedown (that hid the Memory header pill).

The routes below, tabled above `registerMemoryRoomChoiceRoutes`
(`internal/domains/learning/learning/memory_rooms_api.go:48`), with pointer comments on the other
register functions (`memoryRoomSurfaceRouteCount` pins the count):

| | Route |
|---|---|
| closed | `GET /api/learn/memory-rooms/{itemId}` — the room itself: spec, summary, lexicon |
| closed | `GET /api/learn/depth-rooms/{itemId}` — the Pro depth rooms: doors, turns, code, facts, probes and standalone solutions, for a viewer holding `problem_scenes` and `premium_content` (`depth_rooms_api.go`) |
| closed | `GET /api/memory-room-overrides` — the published-room manifest; unauthenticated, proxy-cached, and the widest read on the surface |
| closed | `GET /api/memory-room-annotations` — measured dot placements per plate; unauthenticated and proxy-cached |
| closed | `GET /api/memory-room-choices` and `PUT /api/memory-room-choices` — a learner's own pick and the write that records it. This is the judgement call: a pick is a selection *over* the content being taken down, nothing outside the rooms pages reads it, and the client loses nothing — `store/persistence/memoryRoomChoices.ts` keeps its local mirror when a pull fails and `lib/network/syncResult.ts` treats a 503 push as retryable, so unpushed picks land when the flag returns |
| closed | `GET /api/learning/memory-room-study` and `PUT /api/learning/memory-room-study` — the learner's room notes, recall log and drill scores, synced to the account. Closed for the same reason as the choice routes: it is state *about* the rooms, nothing outside them reads it, and the client loses nothing — `web/src/surfaces/learning/learn/memory-room/study/studySync.ts` keeps the device copy when a pull fails and a 503 push is retryable. No per-item entitlement filter: the routes serve no room content, and dropping rows for rooms locked today would delete work the learner made |
| open | every `/api/admin/memory-rooms*` route (all seven: the gallery read and write, single-room status, override reset, and the three annotation routes) — the operator's de-escalation desk, all behind `CanEditContent`, and unreachable by a learner while every learner route is closed. Same carve-out `internal/domains/career/calendly` keeps for the owner's unpublish |

Refusals are the same `503` + `Retry-After: 60` the drain uses. Two properties
worth keeping, both pinned by
`internal/domains/learning/learning/memory_rooms_release_flags_test.go`:

- **The refusal lands before any row and before any cacheable header.** In the
  four routes gated this round the check is literally the first statement,
  which on the two public mirrors puts it ahead of their
  `Cache-Control: public, max-age=60`
  (`internal/domains/learning/learning/memory_room_admin_api.go:274-281`,
  `internal/domains/learning/learning/memory_room_annotations_api.go:219-226`) so a shared cache
  cannot hold a 503 past a flag flip. The room read is the one exception and a
  harmless one: `sceneCacheControl` runs first there and sets
  `private, no-store` (`internal/domains/learning/learning/memory_room_book_api.go:212`). The
  test states the property rather than the placement — for every registered
  memory-room route it asserts the refusal carried no write and no `public`
  cache header.
- **It is independent of `scenes`.** A Scene Book takedown must not close a
  room. `problem_scenes` still unlocks rooms past the free/taste walk; that
  is a billing control, not a release one.

`SiteConfigProvider` calls both public mirrors unconditionally at every boot
(`src/shell/config/SiteConfigProvider.tsx:300-303`). Each swallows a failure and
leaves its map empty, which is the safe default, so the switch is honoured — but
while the flag is off those are two wasted boot requests.

`internal/domains/learning/learning/memory_rooms_release_flags_test.go` is the
third route-walking release test, after `interview`'s and `credential`'s: it
parses every non-test file in the package and keeps the patterns containing
`memory-room` (twelve today, across three register functions), so a room route
mounted from a new sibling file is caught as well — at the price of covering
only that surface, not the package's four other flags.

## Drain tables for the capability switches

Six switches close an API as well as hiding their UI, and all six are drains
in the interview sense: what *starts* something new closes; reads, records of
what already happened, and de-escalations stay open. Each table below is the
one written above its `Register` (or register function) and pinned by that
package's release test.

### Learning: `code_runner`

`code_runner` — `internal/domains/learning/learning/run_token_api.go:72`. The client half is a
mirror read by `runCode`, `runOnPiston` and `judgeTrustedRun`, which also
covers browser-worker JavaScript runs that never ask for a token:

| | Route |
|---|---|
| closed | `POST /api/learning/run-token` — minting the token is what starts every sandbox run |
| closed | `POST /api/learning/run-challenges` — the trusted judge executes the code server-side; checked after the existing `run_attestation` check |
| open | `GET /api/learning/run-quota` — the allowance stays visible |
| open | `POST /api/learning/verify-run-v2` — verifies a run that already happened |
| open | `POST`/`GET /api/learning/submissions`, `GET …/submissions/{id}` — records of past runs |

### Learning: `token_unlocks`

`token_unlocks` — `internal/domains/learning/learning/tokens_api.go:27`. Freezes spending, not
holdings:

| | Route |
|---|---|
| closed | `POST /api/learning/tokens/spend` — the wallet debit and the grant it buys |
| closed | `POST /api/learning/recall-dojo/{problemId}/unlock` — the same debit through another route |
| open | `GET /api/learning/tokens` — balance and holdings stay readable |
| open | `POST /api/learning/premium-operations/{operation}/authorize`, `…/timed-assessments/grade` — spend a plan usage meter, never wallet tokens |
| elsewhere | `POST /api/learning/run-token` debits for a run, so it sits on `code_runner` |

### Learning: `coaching`

`coaching` — `internal/domains/learning/learning/coaching_api.go:712`:

| | Route |
|---|---|
| closed | `PUT /api/coaching/sharing/{educatorId}` — grants or widens an educator's view |
| closed | `PATCH /api/assignments/{id}`, `POST /api/educator/assignments`, `PUT /api/educator/assignments/{id}` — assignment writes |
| closed | `POST /api/educator/learners/{learnerId}/notes`, `PUT /api/educator/notes/{id}` — note writes |
| open | every `GET` (educators, sharing, assignments, learners) |
| open | `DELETE /api/coaching/sharing/{educatorId}` — a learner can always withdraw sharing; while the flag is off this is also their only way to narrow it |
| open | `DELETE /api/educator/notes/{id}` — an educator can always retract a note |

### Learning: `study_canvas`

`study_canvas` — `internal/domains/learning/problemcanvas/api.go:56`:

| | Route |
|---|---|
| closed | `PUT /api/problem-canvases/{itemId}` — every save, a reset included |
| open | `GET /api/problem-canvases`, `GET /api/problem-canvases/{itemId}` — a learner can still open and copy out their work |
| open | `DELETE /api/problem-canvases/{itemId}` — writes nothing; it explains that canvases reset rather than delete |

### Learning: `credentials`

`credentials` — the machine-read table in
`internal/domains/learning/credential/release_flags_test.go:75`:

| | Route |
|---|---|
| closed | `POST /api/credentials` — self-issuance mints a durable signed credential |
| open | `GET /api/credentials`, `POST …/{id}/revoke`, `POST …/{id}/rotate-slug` — holders keep listing, revoking and re-slugging what they have |
| open | `GET /api/credentials/public/{slug}` and its metadata, the JWKS — verification outlives any takedown |
| open | `/api/admin/credentials` — the operator console |

### Learning: `certifications`

`certifications` gates the Learn certification ladder and its program endpoints.

| With the flag off | Route |
|---|---|
| closed | `GET /api/certifications/rules`, `GET /api/certifications/standing`, and `POST /api/certifications/{id}/claim` |
| open | Existing awards remain available through `GET /api/credentials` and their public verification links. |

Signed-in standing and claim eligibility use the same server-owned evidence, including verified
runs and completed required coursework. A plan downgrade leaves the learner's existing awards
available. A revoked award remains visible to its holder, and the same rules version cannot be
claimed again.

### Identity: `signups`

`signups` — `internal/domains/identity/auth/api.go`, above `Register`. Pauses growth, never
access. Whether a provider sign-in is a *first* one is only known inside the
identity transaction, so the handler marks the context
(`profile.WithSignupsPaused`) and `resolveIdentityTx` refuses with
`ErrSignupsPaused` before it creates a profile or upgrades a guest. The refusal
is `503` + `Retry-After: 60` with the code `signups_paused` rather than the
generic body, because the sign-in dialog has to tell a newcomer what happened
and that members are unaffected; OAuth (and native app sign-in, which finishes
there) redirects with `auth_error=signups_paused` instead.
`TestEveryExternalSignInCarriesTheSignupsContext` parses the package and fails
on any identity call that skips the marked context, which is what covers the
wallet route and the next sign-in method to be added:

| | Route |
|---|---|
| closed | `POST /api/auth/signup` — new password accounts and guest upgrades |
| closed | `GET /api/auth/{google,github}/callback`, `POST /api/auth/otp/verify`, `POST /api/auth/wallet/verify` — only for a new identity or a guest upgrade |
| open | `POST /api/auth/login` and every provider sign-in for an identity that already has an account |
| open | linking another provider to a signed-in member's own account |
| open | `POST /api/auth/guest` — an anonymous session, not an account; every visitor gets one at boot |
| open | password reset, activation, logout, `/me`; `/api/auth/providers` reports `signup.enabled: false`, which hides the dialog's sign-up tab |

## Why the guards exist: the full record

All of these shipped. The `interview` incidents are recorded in
[its README](../../domains/career/interview/README.md#why-the-tables-exist) and
the vacuous `billing` guard in
[the billing README](../../domains/commerce/billing/README.md#the-release-test-asserts-the-discriminator).

- **`pattern_verse`** defaulted `true` in TypeScript and `false` in Go. The
  server's value wins, so `/learn/pattern-verse` was dark in production while
  `sitemap.xml`, `robots.txt` and `llms.txt` all advertised it. The SEO guard
  could not see it because it asserted over `SEO_ROUTES`, which is the route
  list *already filtered* by the same defaults it was checking.
- **`mind_maps` shipped `lifecycle: 'ga'` with `defaultOn: false`** for two
  weeks. One unexplained line in `9afe8bdea` — an otherwise unrelated
  draft-persistence refactor whose message never mentions mind maps — took the
  deck at `/learn/mind-maps`, its Practice nav row and its landing and pricing
  footer links dark for every learner, while the registry went on calling the
  surface shipped. No guard could see it, because the flag was gated everywhere
  it should be: it had a route gate, a nav gate and real consumers, so the
  "at least one real gate for every flag" check and the client-enforced list
  both stayed green throughout. Nothing read `lifecycle` against `defaultOn`
  until the rule ([The definition](../../../../docs/FEATURE-FLAGS.md#the-definition)) was written down and enforced.
- **`memory_rooms`** existed only in TypeScript. Three routes and a nav pill
  gated on a key the API had never heard of, so it never reached a learner and
  no operator could ever turn it off. The admin console rendered the switch,
  permanently disabled, with the explanation in a `title` tooltip. Gating the
  rooms GET fixed the switch and left the surface half open: the first pass
  enforced the flag on `GET /api/learn/memory-rooms/{itemId}` only, so during a
  content takedown two **unauthenticated** mirrors kept serving the full
  published-room manifest and every measured dot placement, and
  `PUT /api/memory-room-choices` kept accepting learner writes. All five
  learner routes enforce it now, with the operator's
  `/api/admin/memory-rooms*` desk deliberately left open — the table above
  says which and why.
- **A mirror was covered by its sibling.** The completeness loop keyed on
  `mirror.flag`, and two mirrors share `notebook_skin`, so the problem-skin
  mirror could stop publishing entirely without failing anything. The mirror
  table *is* the enforcement for a client-only flag; there is no second gate
  behind it.

One generated contract removes the first class of bug. `TestPublicFlagsCovers-
EveryDefinition` and the drift panel remove the second. `verifyFeatureGates`
removes a handler reaching the mux unwired, and the route-walking tests in
`internal/domains/career/interview`, `internal/domains/learning/credential` and `internal/domains/learning/learning`'s
memory-room surface remove an undecided route where they run — but only there,
so the third class is contained rather than eliminated.
The rest are why the guards in [the gates table](../../../../docs/FEATURE-FLAGS.md#gates) assert what they assert rather
than merely running.
