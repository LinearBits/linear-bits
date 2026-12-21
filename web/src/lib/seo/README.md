# SEO artifacts and release flags

How release flags decide what a crawler sees. Which artifacts are generated,
and why only a regeneration and a redeploy can advertise a page, is in
[docs/FEATURE-FLAGS.md](../../../../docs/FEATURE-FLAGS.md#turning-a-flag-on-is-not-always-a-launch).
Paths are relative to `web/` unless they start with `internal/`, which means
`backend/`. Run the npm scripts on this page in `web/`, or from the repository root
as `npm --prefix web run <script>`.

## Generated artifacts

The SEO artifacts are generated at **build time from the shipped defaults** in
`src/lib/featureFlags.ts`, not from the live config. `npm run build-seo-assets`
writes six committed files under `public/`: `robots.txt`, `sitemap.xml`,
`llms.txt`, `llms-full.txt`, `seo-redirects.json`, and `seo-route-shells.json`
(the `<head>` and body that the server sends on a cold load of a known route).
It also refreshes the public problem metadata in `src/content/_generated/`.
`isRouteShipped()` reads `DEFAULT_FEATURE_FLAGS`, so a route whose flag ships
`defaultOn: false` is filtered out of `SEO_ROUTES` and never reaches an
artifact. `npm run build:route-manifest` writes `spa-routes.json`, the
production server's path allowlist, from the same build-time defaults.

This is the general rule, not a quirk of any one surface: **flipping a switch in
the console can make a page reachable, but only a regeneration and a redeploy
can advertise it.** The console says so — the detail sheet renders an "Impact
when on" warning **counting** the URLs a flag gates that no generated sitemap
names, above a list that names the hub paths individually and each generated
family as a single line.

## What `routes.seoFlags.test.ts` asserts

It runs inside `check:flag-invariants` and asserts, over the hand-written
`ROUTE_LIST`: each SEO row declares **exactly** its route's `requiredFlags` keys
— the literal set, not the closure; a route is advertised iff its whole
dependency closure ships reachable; and no advertised route's closure contains a
fail-closed flag, except the reviewed paths in `FAIL_CLOSED_ADVERTISED`
(`/pricing`, `/pro`, and `/enterprise`: `billing` must fail closed, and a missing
marketing page beats an unenforced checkout). It then walks the rows the _generated_
families actually **emit**, which are most of the sitemap: the same declared-set
check, plus a single combined assertion that no emitted row's closure is
default-off, preview-only (`buildAvailability`) or fail-closed, with no exception
list on that side. A non-vacuity assertion pins the emitted families to exactly
`EXPECTED_EMITTED_FAMILIES`, which holds `learn-map` and `learn-memory`. The Tech
Encyclopedia has no generated family: its entries are edited at runtime, so there
are no build-time URL rows for them.

## `/learn/tech` is deliberately not a public crawlable surface

The Tech Encyclopedia ships `defaultOn: false`, `failureMode: 'closed'`, and
`lifecycle: 'preview'`. Turning the `tech` flag on makes the page **reachable**
— the route resolves, `/learn/tech` and `/learn/tech/{skill}` deep links load
the SPA on a cold request, and the six public `/api/tech-skills` routes
(catalog, categories, lookup, `GET /api/tech-skills/{id}`, and the résumé
interview-prep pair `POST /api/tech-skills/skill-prep` and
`POST /api/tech-skills/skill-prep/evaluate` — all six wrapped in `publicFeature`
in `internal/domains/learning/techskills/api.go`) stop answering 503 —
for anyone who already has the URL. It does **not** advertise it: `robots.txt`
still carries `Disallow: /learn` with no longer `Allow: /learn/tech` to win that
prefix match back, and no sitemap or `llms` file lists a `/learn/tech` URL.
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
   can see. `robots.txt` gains `Allow: /learn/tech`, because `reAllowedPaths()`
   filters `SEO_ROUTES` and `/learn/tech` stops being filtered out (a prefix
   match, so it covers the entry pages too). `sitemap.xml` and the `llms` files
   gain the hub. They do not gain a row for each entry: the generator emits no
   build-time URLs for the encyclopedia. Commit what changed, or
   `npm run check-seo-assets` fails next.
5. Run `npm run check:flag-invariants`. If you also add a generated family for the
   entries, `EXPECTED_EMITTED_FAMILIES` in `src/lib/seo/routes.seoFlags.test.ts`
   fails until you add its key. That test is a deliberate tripwire: a family
   appearing is a legitimate launch, and a family disappearing almost never is.
6. Redeploy the learn app. Until the new bundle and the new artifacts are live,
   steps 1–5 have changed nothing a crawler can see.
7. Only then flip the switch in `/admin/flags` — which by that point is the
   emergency stop rather than the launch.
