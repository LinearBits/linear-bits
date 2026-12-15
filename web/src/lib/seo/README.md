# SEO artifacts and release flags

How release flags decide what a crawler sees. Which artifacts are generated,
and why only a regeneration and a redeploy can advertise a page, is in
[docs/FEATURE-FLAGS.md](../../../../docs/FEATURE-FLAGS.md#turning-a-flag-on-is-not-always-a-launch).
Paths are relative to `web/` unless they start with `internal/`, which means
`backend/`.

## Generated artifacts

The SEO artifacts are generated at **build time from the shipped defaults** in
`src/lib/featureFlags.ts`, not from the live config. `npm run build-seo-assets`
writes six committed files under `public/`: `robots.txt`, `sitemap.xml`,
`llms.txt`, `llms-full.txt`, `seo-redirects.json`, and `seo-route-shells.json` (the prerendered `<head>`
and body for the public problem and Memory Language routes — the only two
families with prerender shells). `isRouteShipped()` reads
`DEFAULT_FEATURE_FLAGS`, so a route whose flag ships `defaultOn: false` is
filtered out of `SEO_ROUTES` and never reaches an artifact. `npm run
build:route-manifest` writes `spa-routes.json`, the production server's path
allowlist, from the same build-time defaults.

This is the general rule, not a quirk of any one surface: **flipping a switch in
the console can make a page reachable, but only a regeneration and a redeploy
can advertise it.** The console says so — the detail sheet renders an "Impact
when on" warning **counting** the URLs a flag gates that no generated sitemap
names, above a list that names the hub paths individually and each generated
family as a single line (`73 more under /learn/tech/…`).

## What `routes.seoFlags.test.ts` asserts

It runs inside `check:flag-invariants` and asserts, over the hand-written
`ROUTE_LIST`: each SEO row declares **exactly** its route's `requiredFlags` keys
— the literal set, not the closure; a route is advertised iff its whole
dependency closure ships reachable; and no advertised route's closure contains a
fail-closed flag, with one reviewed exception (`FAIL_CLOSED_ADVERTISED =
{'/pricing'}`, line 42 — `billing` must fail closed, and a missing marketing
page beats an unenforced checkout). It then walks the rows the *generated*
families actually **emit**, which are most of the sitemap and which an earlier
version of this guard never looked at: the same declared-set check, plus a
single combined assertion that no emitted row's closure is default-off,
preview-only (`buildAvailability`) or fail-closed — no exception list on that
side. A non-vacuity assertion pins the emitted families to exactly
`EXPECTED_EMITTED_FAMILIES` — `learn-map`, `learn-problems` and
`learn-memory-language` (declared at line 137, asserted at line 161): the
tech-skill family is written but emits nothing while `tech` is dark, so
**turning `tech` on and regenerating will fail this line** — that is deliberate,
and step 5 of the launch checklist below is where you update it.

## `/learn/tech` is deliberately not a public crawlable surface

The Tech Encyclopedia ships `defaultOn: false`, `failureMode: 'closed'`, and
`lifecycle: 'preview'`. Turning the `tech` flag on makes the page **reachable**
— the route resolves, `/learn/tech` and `/learn/tech/{skill}` deep links load
the SPA on a cold request, and the six public `/api/tech-skills` routes
(catalog, categories, lookup, `GET /api/tech-skills/{id}`, and the résumé
interview-prep pair `POST /api/tech-skills/skill-prep` and
`POST /api/tech-skills/skill-prep/evaluate` — all six wrapped in
`publicFeature`, `internal/domains/learning/techskills/api.go:78-83,95`) stop answering 503 —
for anyone who already has the URL. It does **not** advertise it: the page still
emits `noindex,nofollow`, `robots.txt` still carries `Disallow: /learn`
(line 17) with no `Allow: /learn/tech` beneath it to win that prefix match back,
and no sitemap or `llms` file lists a `/learn/tech` URL.
That is the intended state today.

Content Studio editors can prepare the catalog while the preview is off. The
Tech skills panel loads `GET /api/admin/tech-skills`, and the six authenticated
write routes also remain available through their content permissions.
`TestAdminWritesStayReachableWithTheTechFlagOff` covers this policy, which is
documented above `internal/domains/learning/techskills/Register`.

The day someone wants it public, it is a checklist, not a toggle:

1. `failureMode: 'open'` — `routes.seoFlags.test.ts` refuses to advertise a
   route whose closure contains a fail-closed flag, and rightly so: a
   fail-closed public page becomes a crawler 404 on the next database hiccup.
2. `defaultOn: true` — this is what `isRouteShipped()` actually reads.
3. `npm run build-feature-flags` and `npm run build-flag-impact`.
4. `npm run build-seo-assets` — this is the step that changes what a crawler
   can see, and it moves four of the five generated files. `robots.txt` gains
   `Allow: /learn/tech`, because `reAllowedPaths()` filters `SEO_ROUTES` and
   `/learn/tech` stops being filtered out (a prefix match, so it covers the
   skill pages too). `sitemap.xml`, `llms.txt` and `llms-full.txt` gain the hub
   plus every `/learn/tech/{skill}` row — 73 of them as the encyclopedia stands
   today, which is what the flag's detail sheet is counting when it says 74 URLs
   will not be advertised by the switch alone. `seo-route-shells.json` does not move:
   the encyclopedia has no prerender shell. Commit what changed, or
   `npm run check-seo-assets` fails next.
5. **Expect a red test on this step, and update it — it is the guard noticing
   the launch, not a regression.** `EXPECTED_EMITTED_FAMILIES`
   (`src/lib/seo/routes.seoFlags.test.ts:137`) is a deliberate tripwire: its
   non-vacuity assertion (`routes.seoFlags.test.ts:161`) pins the emitted
   content families to exactly the three that ship today, and a live `tech`
   flag adds `learn-tech` as a fourth. The failure message spells out both
   directions — a family appearing is a legitimate launch, a family
   disappearing almost never is. Add `learn-tech` to that list as part of the
   launch, then re-run step 4.
6. Redeploy the learn app. Until the new bundle and the new artifacts are live,
   steps 1–5 have changed nothing a crawler can see.
7. Only then flip the switch in `/admin/flags` — which by that point is the
   emergency stop rather than the launch.
