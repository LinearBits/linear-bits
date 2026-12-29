# Billing & Services Engine

DB-driven entitlements for LinearBits. Learn opens authored content, with learning saved in the browser. Pro funds learning saved to the account, hosted execution, AI tools, higher live collaboration limits, and managed Jobs tools.

## Concepts

| Concept | Table | Meaning |
|---------|-------|---------|
| Service | `billing.services` | Product area (learn, jobs, autoapply, …) |
| Entitlement | `billing.entitlements` | `flag` (boolean) or `meter` (numeric quota) |
| Plan | `billing.plans` + `billing.plan_prices` | Subscription tier and sellable cycles. Learn shows Free + Pro; Starter stays for Job / legacy. Only active cycle rows with a configured Stripe price are public. |
| Offer | `billing.offers` | `pack_one_time`, `addon_recurring`, or `product_one_time` |
| Grant rule | `billing.grant_rules` | What a plan/offer gives (flag, meter amount, or content ref) |
| Paywall | `billing.paywalls` | Content `course`/`topic`/`item` → required entitlement or offer |
| Grant | `billing.grants` | Per-user purchase/admin/promo access |
| Subscription item | `billing.subscription_items` | Active recurring add-ons |
| Meter balance/ledger | `billing.meter_balances`, `billing.meter_ledger` | Spendable quotas |

## Seeded meters

- `job_applies` — Free and Starter receive five email credits per UTC month. Pro receives 200 monthly credits shared between email and AI Apply. Free accounts also get five browser submissions once per account from the separate Jobs trial. Assisted Apply opens the employer form and records the application without spending a credit.
- `tracked_jobs` — jobs added to the Jobs pipeline or applied to (Free/Starter 20 per UTC day, Pro unlimited). Linear Jobs spends it for the website, Job Companion and MCP alike, once per job per day; the rules are in [Daily limits](https://github.com/LinearBits/linear-job/blob/main/docs/ARCHITECTURE.md#daily-limits).
- `ai_requests` — managed AI Coach replies. The Pro pilot is capped at 20 per UTC day and Free gets zero hosted replies. Run Studio's post-accept interviewer review (`solution_review` mode) spends from the same allowance. The existing customer access feature flag controls rollout.
- `sandbox_runs` — paid hosted Run, Run All, and verified Submit share this allowance (Pro 100 per day, legacy Starter 500 per day, Free 3 per day). Read it with `GET /api/learning/run-quota`. A supported browser-local run uses no hosted allowance.
- `debug_traces` — separate hosted debug allowance (Free/Starter 0, Pro 200 per day). Spend it with `POST /api/learning/run-token` and `action: "debug"`; `debug_trace` is also required for both hosted and browser-local JS tracing.
- `printable_pack_exports` — printable study packs per month (Free/Starter 0, Pro 100 a month; spent by `POST /api/learning/premium-operations/printable-packs/authorize`).
- `timed_assessment_starts` — timed mock assessments per week (Free/Starter 0, Pro 50 a week; spent by the `timed-assessments` authorize route). Both routes charge one use per prep plan the account owns per period (a reprint or reload of that plan is free); a `targetId` that is not such a plan counts on every call.
- `interview_boards` — active hosted board standing limit. Free has one, Pro has ten, and legacy Starter has 50. The owner can read or export existing boards after a downgrade. The same per-owner lock applies when starting or reopening a board and when confirming a booking. Scheduled interview boards reserve a slot on confirmation.
- `booking_links` — active scheduling links an owner keeps (countable, Free 1, Pro/Starter 25). `POST /api/calendly/event-types` and a PATCH back to `status: active` answer the usage-limit 402 when full, re-checking the count under a per-owner lock in the write's transaction; links kept after a downgrade stay live.
- `board_guests` — guests a host approves into one board at once (countable, Free 1 for 1:1 pairing; Pro/Starter 9, for ten editors including the host). `POST /api/interviews/sessions/{id}/participants/{profileId}/approve` answers the usage-limit 402 when full, re-checking the count under a per-board lock.
- `certificate_claims` — certifications claimed per month by an account without Personalization (Free/Starter 0, Pro unlimited). Above 0, the claim route's `httproute.Allowance(certificate_claims)` declaration lets `POST /api/certifications/{id}/claim` past the Personalization and Pro walls and the claim handler spends one per certification per period.
- `streak_freezes` — monthly streak-freeze shields counted in the learner's local calendar month (`public.learning_streak_freezes`, Free/Starter 1, Pro 4). Read and spent via `/api/learning/streak-freezes` (falling back to 1/4 if the registry predates the rule).
- `learn_tokens` — historical Learn wallet retained for old balances and grants; learning access no longer spends it
- `resume_slots` — active source résumés (Free/Starter 4, Pro 20). Saved versions and application snapshots do not consume slots.
- `resume_exports`, `semantic_matches`

Top-up add-ons are recurring offers whose grant rule stacks on a meter: `topup_runs_20` (+20 sandbox runs), `topup_boards_10` (+10 interview boards), `topup_guests_3` (+3 board guests), `topup_booking_links_5` (+5 booking links), `topup_ai_coach_50` (+50 AI coach replies), `topup_certificates_3` (+3 certificate claims). They ship inactive: an active offer needs a Stripe price, so an operator attaches one in Billing Catalog → Offers, switches it on, and retunes the amount in the Usage limits add-on column.

Every meter key belongs in `entitlement.AllMeters`. Admin resolution and `knownMeterKey` both read that list, so a meter missing from it is a meter admins get no allowance for and whose nil-amount grant is misread as a boolean flag.

## Pro features

Which plan includes a feature is a flag entitlement plus its plan grant rules, and nothing else:
there is no second switch in site config. Operators edit it in **Billing Catalog → Pro features**
(`GET /api/admin/billing/plan-features`, `PUT /api/admin/billing/plan-features/{key}` with
`{active?, plans?: {planId: bool}, offers?: {offerId: bool}, reason}`). A save is one transaction
with one `billing.plan_feature_update` audit entry; it needs a reason, refuses a paid plan that
lacks a feature Free includes, keeps `learn` on Free, and leaves the `learn` and `personalization`
rows' on/off switch alone (the `personalization` row is the free-learning policy switch, see below).
The same transaction adds or removes the key in that plan's `public.plan_catalog.features`, the copy
the gates fall back to when the registry cannot load and the engagement report reads.
Each row's metadata — product area, what it opens, where it is enforced, what switching it off does,
and the Usage limits meters that cap it — lives in
`backend/internal/platform/entitlementkit/feature_surfaces.go`; add a row there with every new flag
(`TestFeatureSurfacesCoverEveryFlag` fails otherwise).

Where the plan decision is enforced:

| Enforced by                                                                        | Features                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API and app                                                                        | `premium_content` (paywall rows), `extra_solutions` (Pro-only beyond `freeSolutionLanguages`, default `["python"]`), `personalization` (route inventory), `code_execution` (run token), `debug_trace` (hosted + browser-local JS step-through tracing, Pro-only), `company_loops` (Mid/Senior company loops, Tech Prep timed drills, incident answers past the first per skill, exact company frequency/recency scores), `depth_rooms` (Depth Rooms, the deep interactive half of Memory House), `printable_packs` (Pro-only), `timed_assessments` (Pro-only), `video_creatives`, `auto_apply` (Jobs AI Apply; Pro-only, capped by `job_applies`) |
| API only                                                                           | `priority_support` (ticket priority)                                                                                                                                        |
| App only — the data is public or client-side, so the learner app walls the surface | `games` (Pro-only), `canvas`, `scheduling`, `memorization`, `plans` (Pro-only for curated sets, company problem sets, session builder, saved plans & Plan Runner; Free Practice Plan & Junior playbooks stay open), `problem_scenes`                                                                           |
| Label only here                                                                    | `learn` (the release flag takes Learn offline), `resumes`, `jobtrace`, `ai_resume` (Jobs service), `unlimited_ai`, `new_features`, `dojo` (retired), `problem_videos` (retired) |

What a learner reads about each feature comes from one registry,
`web/src/lib/billing/proFeatures/`. The [Pro pages](../web/src/surfaces/commerce/pro/README.md)
(`/pro` and `/pro/<feature>`), the usage page, the plan gates and the upgrade dialog all render from
it. It describes features and never grants them; a new Pro-only flag needs an entry there too.

Metered surfaces stay enforced by the API whatever the flag says: runs (`sandbox_runs`), debug
traces (`debug_traces`), boards and guests, booking links, packs, assessments and AI replies.

The learner app reads the same answer: a feature is open to everyone when the catalog's Free plan
includes it, and otherwise needs an entitled account. `GET /api/billing/catalog` also publishes each
plan's meter allowances (`plans[].allowances[meter] = {limit, period}`, `-1` = unlimited), so run,
trace and limit copy quotes what `SpendAllowance` enforces instead of literals. Every plan includes
`allowances`. An empty object means the plan has no meter rules. The Site Config → Solution
languages setting (`freeSolutionLanguages`) defaults to `["python"]` (since `20261220033129_pro_gate_six_features.sql`). The content
API uses the list for viewers without `extra_solutions` and caches it for five seconds on each replica.
The MCP tools `get_problem` and `get_problem_solutions` apply the same list, so a Free account reads
Python over MCP; the Pro languages a problem also has are named in `proSolutionLanguages`.

Which problems are Pro is content, not a feature: **Billing Catalog → Content access**
(`GET/PUT /api/admin/learn/content-access`) edits optional course and problem `premium_content` paywalls. A
Pro course is decided per problem (`proCourseWall` in
`backend/internal/domains/learning/content/course_wall.go`, shared by the problem
page, catalog cards, batch probes, the run token and the admin view): a problem is Pro when any of
its placements sits in a Pro course, unless it is in the curated free set on any placement. It
applies to signed-in Free members and guests alike, keeps the read preview a Pro problem keeps,
names Pro as the plan that opens it, and never locks lessons. If the catalog that maps placements to
courses cannot be read while course walls exist, the check fails closed. Legacy topic rows, course
rows Content access does not own (an offer), and the positional gate apply only when the
free-learning policy is off; legacy item rows still wall guests. Every problem in the API catalog carries `accessTier: "free" | "pro"` for every viewer, so Pro badges and upsells follow Content access edits; the bundled offline snapshot carries only the 24-problem Easy Free Practice Plan. Under the open problem library policy (`20261218022800_open_problem_library_and_solutions.sql`), newly authored, imported, or pack problems default to Free across all difficulties (`Easy`, `Medium`, `Hard`, and unrated) unless explicitly overridden to Pro, and unrelated edits preserve manual Content access overrides.

Upsells name the cheapest sold plan: `MinPlanFor` scans Free, then Pro, then the legacy Starter. When the
catalog loaded and no plan grants the entitlement (an offer-only flag), it names no plan (`min_plan`
is omitted) rather than Free; with no catalog it falls back to Pro for paid flags.
Every Billing Catalog write drops the entitlement registry and the memoized content catalog on the
replica that served it; other replicas follow once both expire (registry about two minutes, content
catalog two minutes, so up to about four). Production runs one backend replica.

## Usage limits (per-period allowances)

`backend/internal/domains/commerce/entitlement/allowance.go` is the one shape every "N per day/week/month" limit shares. A plan's allowance is its grant-rule amount for a meter (NULL = unlimited, no rule = no allowance, and the surface falls back to its flag gate), and the period is the meter's `reset_period`: `day` (UTC), `week` (ISO, Monday 00:00 UTC), `month`, or `never` (a lifetime total). `AllowanceFor` reads without spending; `SpendAllowance` debits with a ref that is free to retry within the period. Offer grant rules stack on the plan amount, so an add-on can sell "+20 runs a day". A manual admin meter grant is not an allowance raise: it credits its amount to the account's balance once (it lifts neither a per-period allowance nor a standing count such as boards, booking links or guests), and when it has an `expires_at`, whatever is left of it is reversed once, the first time the allowance is claimed after that time. A plan allowance of 0 still spends purchased or granted credit already in the balance, and `AllowanceOffered` counts such a balance as offered. Switching a meter's entitlement off removes the limit and returns the surface to its plan gate. Every spent allowance answers 402 with one body, `{reason: "usage_limit_reached", key, limit, remaining: 0, period, resets_at, min_plan}` (`entitlement.LimitReachedBody`); `min_plan` is the cheapest sold plan whose allowance beats the current limit and is omitted when none does (a Pro member at Pro's cap is not told to upgrade to Pro). The client parser is `web/src/platform/api/usageLimitApi.ts`.

Operators edit all of it from **Billing Catalog → Usage limits** (`GET /api/admin/billing/usage-limits`, `PUT /api/admin/billing/usage-limits/{key}` with `{period?, active?, plans?, offers?, reason}`; each cell is `{mode: none|unlimited|limit, limit}`). A save is one transaction with one `billing.usage_limit_update` audit entry, requires a reason (up to 500 characters), refuses a paid plan allowance lower than Free, and invalidates the registry. To add a new limit: insert the meter entitlement and its plan rules in a migration, add the key to `entitlement.AllMeters` and `usageLimitSurfaces`, and call `SpendAllowance` at the route that does the work.

Allowance claims (`ClaimAllowance`: AI, sandbox runs and every `SpendAllowance` meter) key each claim by period and limit and grant deltas, never refills. The period's first claim tops the balance up to the limit and trims allowance carried over from a larger one. A later claim at another limit (an upgrade, a downgrade, an add-on or a catalog edit inside the period) moves the balance by the difference from what the period already credited: a raise after spending adds only the raise, and a downgrade (on a `never` meter too) takes back what is left of the larger allowance, down to zero, never purchased or granted credit. Repeated claims at one limit are idempotent. Billing-cycle top-ups also key each claim by cycle end and limit; a higher limit raises the balance once, a downgrade neither claws back nor adds another grant, and only the plan subscription's sync claims them (never an add-on's, whose period end is not the plan's). Legacy unkeyed claims block further grants until their period ends. AI charges and refunds use an attempt key, so a retried request can be charged again after a refund.

## Learn access and personalization

Under `20261218022800_open_problem_library_and_solutions.sql` (superseding the Easy-only split of `20261214043754_easy_only_free_problems.sql`), as narrowed by `20261220033129_pro_gate_six_features.sql`, signed-in Free and legacy Starter accounts hold `premium_content` and `scheduling`, opening the entire problem library (Easy, Medium, and Hard), non-problem lessons, and topic checkpoints — including immediate Python reference and alternate solutions without a consent wall or solution-view penalty on verified passes, Doodles, Code Insights, Similarity relationships, Memory Rooms, one personal scheduling link, and a daily taste of hosted runs (`sandbox_runs = 3/day`). Go, Java, and TypeScript solutions, debug traces, Game Dojos, practice plans outside the Free Practice Plan, timed assessments, printable packs, and Depth Rooms are Pro (Free allowances for the metered ones are 0). Signed-out guests keep every Easy problem and the 24-problem `free-practice` plan (`guestTasteCount = 24`) completely open (with solutions), while Medium and Hard problems outside the guest taster render a read-only statement preview prompting `Sign in free` (`min_plan: "free"`, `requires_auth: true`, `preview: true`, `access: "read"`). All 25 stops on the public Memory Gallery Tour display their room art, captions, and recall cues without an account while signed-out Medium/Hard practice prompts `Sign in free`. The MCP Learn workspace tools (`get_problem` with `includeSolutions` and `get_problem_solutions`) likewise allow signed-in Free accounts to inspect all problems, returning only their Python reference solutions. The `personalization` entitlement stays Pro-only (with legacy Starter), offer-backed content access is preserved, and historical token balances remain available for audit.

`personalization` is a Pro grant (legacy Starter keeps it too): Free accounts and guests keep progress, notes, drafts, plans, and review history in the browser, while bookmarks and tags follow every signed-in account (the `marks` sync lane) and the Jobs settings namespace stays writable on Free. Pro saves learning to the account on every device; Profile → Saved learning lets a Pro learner keep it on one device instead (`store/user-prefs/learningStoragePrefs.ts`, per account and browser). In the app, `usePersonalizationAccess` returns `canMark` (the plan saves to the account; gate server writes on it), `canSave` (may save in this browser; local stores use it), and `savesToAccount` (Pro and not device-only; background sync uses it). Signing out sets the browser's learning aside under the account (`stashAccountLearningState`) on every plan, so work kept on the device returns at the next sign-in on that browser; as on mobile, a set-aside copy expires after 90 days unused and at most 5 accounts' copies are kept (least recently used dropped first; the account signing back in always gets its own), and closing the account deletes its copy (`eraseAccountVault`). Scratch pads other than My Notes, Run Studio and lesson run history and snapshots, and type-along records and weak keys also save to the account for Pro (Pro-gated `GET`/`PUT /api/learning/{scratch-pads,run-history,typealong-records}`, client `store/persistence/syncedRecords.ts`); a per-account baseline tells deletes made on another device from work this browser never synced, so existing browser copies merge up instead of being replaced. Account copies Free learners saved after 464 stay on the server and merge back on upgrade. Guests can explore and grade public practice without saving an account record. Checkpoint grading (`POST /api/learning/grade-checkpoint`) answers pass or fail only (`scoring: "pass_fail"`: `correct`/`pct` are the total/100 on a pass and 0 on a fail), under a cooldown shared by every replica that starts at 5 seconds and doubles after the third consecutive failure (capped at 15 minutes; a pass resets it). Signing in merges the guest device once (`POST /api/learning/guest-import`), within 14 days of the later of account creation and email verification; the merge applies the sync soft-latches against the stored rows inside its transaction, and a later import answers 409 `guest import already used` (or `guest import window closed`). Existing account data and basic export remain accessible on downgrade: the owner-only reads `GET /api/progress`, `/api/reviews`, `/api/notes`, `/api/drafts`, `/api/enrollments`, `/api/reads`, `/api/assessments` and `/api/typealong-progress` stay open on every plan, while their writes stay Pro (rows on problems the plan no longer opens are still filtered by the catalog gate). The runner API authorizes hosted judging with the execution entitlement and the run allowance. Certificate claims still use the separate certificate entitlement and existing verified evidence requirements.

Configure customer offers and verification checks in your instance Admin → Billing Catalog and Site Config.

## Checkout trust: tax and terms consent

Stripe Checkout sessions (plan and offer) can collect tax and a Terms of
Service consent, but both need dashboard state first: Stripe Tax needs an
origin address and registrations, and consent collection needs the public
Terms and Privacy URLs set on the account (`https://linearbits.com/terms`,
`https://linearbits.com/privacy`). A session created before that work errors,
so the code adds nothing until the owner flips the switches on the backend:

| Env | Effect |
| --- | --- |
| `STRIPE_AUTOMATIC_TAX=true` | `automatic_tax.enabled` on every Checkout session, and consent collection unless the next row says otherwise |
| `STRIPE_TERMS_CONSENT=true` / `false` | collect `terms_of_service: required` on its own, or keep it off while tax is on |

The webhook stamps an accepted consent onto the profile and the
`terms_acceptances` history with surface `checkout`; password
sign-up records surface `signup`, and `POST /api/profile/terms-acceptance`
covers OAuth sign-ins, guest upgrades and re-prompts after a terms revision.
The current version is `site_config.legalTerms.version`, editable from Admin →
Site config. Learn shows any signed-in member whose recorded version differs
from the published one a "terms have changed" row with an I agree button
(`web/src/shell/auth/TermsUpdateBanner.tsx`, surface `profile`); it
is hidden while an operator is viewing as that member. The mobile sign-up form
sends `accept_terms` from its own required checkbox.

## Operator alerts

`invoice.payment_failed` and `charge.dispute.created` page the operator through
`backend/internal/platform/opsalert` (webhook `OPS_ALERT_WEBHOOK_URL`, else the contact
inbox), keyed per invoice or dispute. Stripe fires `invoice.payment_failed` on
every Smart Retry, days apart, so only the first attempt (`attempt_count` ≤ 1)
pages; the customer is mailed on the first attempt and on the final one (no
`next_payment_attempt`). A Pro
portal configuration that fails validation pages `billing.portal_validation.<book>`
while portals fall back to its cancel-only twin (see [Migrations](#migrations)). The
worker in the same package also watches for a Stripe webhook backlog: any event
stuck in `processing` past its claim lease or left `failed` for more than 15
minutes, the same line `platformReportOverallStatus` draws in the daily report.
Each stuck or failed event pages at most once a day (`stripe.webhook_event.<id>`
in `ops_alert_events`); a new failure still pages within one debounce window,
and Admin → System → Webhooks keeps listing every failed row. An owner can
**Dismiss** a failed event there once it has been handled another way (for
example when Stripe can no longer resend it), and likewise an event stuck in
`processing` past its 15-minute claim lease (a handler that died mid-apply): `POST
/api/admin/system/webhooks/{id}/dismiss` stamps `dismissed_at`/`dismissed_by`
(audited), the row stays listed with its status and a "dismissed"
badge, and the backlog check skips it. The event failing again clears the
dismissal (`FailWebhookEvent`), so it pages again; other events are unaffected.
The 5xx-rate alert does not count a `503` answered while a release flag (kill
switch) was off in that request: that is a drained feature, not a failing API.
Each replica counts only its own answers, so the line `OPS_ALERT_5XX_PER_MINUTE`
(default 20, fleet-wide) is divided across `OPS_ALERT_REPLICAS` (default 1):
set it to the backend's replica count whenever `numReplicas` changes, or an
outage split across replicas stays under the line on each one.

## Subscription status and access

`EffectivePlanIDAt` decides which plan gates access. `active` and `trialing` keep the plan; `comp` keeps it until the admin grant's `current_period_end`; `past_due` and `unpaid` keep it until `current_period_end` (with no period end on file they fall back to free); everything else is free.

The dunning grace is at most **14 days**. Stripe advances the period when it bills a renewal, paid or not, so the stored period end of a failed renewal was the end of the unpaid period (a year on an annual plan) and kept moving while Stripe retried. The `profiles_bound_dunning_access` trigger stamps `profiles.past_due_since` when a profile enters `past_due`/`unpaid` (again for a different subscription id) and caps `current_period_end` at 14 days after it on every write while the status stays there, whichever code path writes it (webhooks, reconciler, admin). Every reader of the period end — both `EffectivePlanIDAt` copies, the SQL mirrors and the client — then reads the account as Free after those 14 days. When Stripe reports the subscription `active` again the stamp clears and the real period end is stored. Accounts already in dunning when the migration ran started their 14 days then. Recurring add-ons follow the same rule (`addonAccessStatuses`): `billing.subscription_items` carries its own `past_due_since` and the same trigger, so an unpaid add-on closes 14 days after its renewal failed.

Free Access gifts (`comp`) stack: each gift extends the account's `current_period_end` from wherever it already ends. Revoking one (`POST /api/admin/comps/{id}/revoke`) takes off only the part of that gift still ahead, moves the gifts stacked after it up by the same amount, and leaves the account's other gifts and unclaimed invitations alone; the account drops to Free only when nothing remains. An account no longer on `comp` (or on open-ended access set in user billing) keeps its plan; only the gift's ledger row is revoked.

Standard Pro **month** and **year** carry a 7-day Stripe trial (`billing.plan_prices.trial_days`). Checkout collects a card upfront (`payment_method_collection=always`) and converts unless the subscriber cancels. Weekly and the Access price book stay at 0 — a 7-day trial on a weekly price gives away the first period, and Access validators require no trial. Every pricing surface — `/pricing`, the landing band, profile billing, and the paywall and upgrade dialogs — opens on **year** (`defaultCycle` in `web/src/surfaces/commerce/billing/catalog/pricingCatalog.ts`, falling back to month then week), surfacing the 7-day trial and annual savings on first paint. While a `?promo=` code is parked (`useParkedPromoCode`), those surfaces open on **month** (else year) instead, because promo codes default to month and year and checkout answers `interval_not_eligible` on week. Eligibility is one trial per customer across both local subscription history (`profiles` and `billing_subscription_events`) and Stripe (`customerEverSubscribed`). A subscription that never became trialing or active (`incomplete`, then `incomplete_expired`) does not count on either side, nor does the `canceled` transition recorded when it expires; the same rule applies to new-customers-only promo codes (`CustomerPaidBefore`). Creating a plan Checkout expires the customer's older open plan Checkout Sessions (and closes superseded promo Checkouts) in the background after the session is returned, so two tabs cannot both be paid and a slow Stripe does not delay the customer's session; and plan checkout answers `409` (`ErrAlreadySubscribed`) while the recorded plan subscription is `active`, `trialing`, `past_due`, `unpaid`, `incomplete` (first payment still confirming) or `paused`; the duplicate-subscription alert remains the backstop; if either lookup fails while a plan trial is at stake, checkout fails closed with a retryable `503` (`ErrTrialEligibilityUnavailable`) rather than dropping the trial and charging immediately. `GET /api/billing/me` exposes `trial_eligible` (`true` only for a signed-in Free account with no prior plan subscription or trial on file) so returning ex-subscribers are not promised a second free trial in the UI. Account signup itself is free with no card required and does not grant Pro.

Plan checkout may send a closed `campaign` (`deadline_v1`, `shorts_v1`, …). The API writes it to Stripe session and subscription metadata when it matches the allowlist; unknown values are dropped.

The dunning grace exists because Stripe retries a failed renewal for days and the customer portal stays open for `past_due` — revoking on the first failed charge took paid features away from someone who could still fix their card. The rule lives once in `shared/planaccess.EffectivePlanIDAt`; the entitlement, billing, billingkit and `jobcontract` helpers call it, so Jobs resolves plans exactly as the host does.

A **full refund** of the charge that paid for the subscriber's current period ends their plan access at once: `charge.refunded` marks the profile `past_due` and moves `current_period_end` to the refund time, which the rule resolves to free. The subscription is not cancelled at Stripe — support may be settling the money another way — so it keeps renewing. Stripe still reports it `active`, so the refund also records the period's end in `profiles.access_revoked_through`; both subscription writers keep a sync of the same subscription and plan inside that period `past_due` with the period already ended. A renewal, a plan change or a new subscription is a new purchase and takes effect normally, so the marker is never cleared. Cancel the subscription as well when the refund should be final. `/api/billing/me` reports `refunded_period_end` while the profile is inside a refunded period, so the billing page shows refund copy instead of dunning copy. A partial refund, a refund of an earlier period's charge (status and period end are left untouched), and a refund of an add-on or credit-pack charge do not shorten plan access; a dispute cancels the subscription at Stripe.

A **full refund or a dispute of a one-time offer's charge** takes back everything that Checkout Session bought (`revokeCharge`): its grants are revoked, its `billing.purchases` row becomes `refunded`, and every meter the offer credited is reversed — whichever meters the ledger holds a credit for under that session, each clamped so a balance never goes below zero. A partial refund revokes nothing. A `refunded` row stays refunded when the checkout event is replayed. Fulfilling a one-time offer whose grant rules resolve nothing (none attached, or every entitlement they name switched off) fails with `ErrOfferGrantsNothing`, so the webhook claim stays failed and visible in Admin → System → Webhooks instead of ACKing a purchase that granted nothing; restore the rules or entitlement and Stripe's retry fulfils it. Only a `completed` purchase of a one-time offer (`pack_one_time`, `product_one_time`) opens an offer in `HasOfferAccess`; a recurring add-on's checkout also records a purchase row, kept as history, but the add-on is open only while its `billing.subscription_items` row is active.

A webhook's effects run on a context detached from the HTTP request, bounded at two 7s Stripe calls plus unwind, or eight for `charge.refunded` and `charge.dispute.created` (which read the charge, its Checkout Sessions, invoice payments, invoice and subscription in turn). When that outlasts the 25s route deadline the response is a 503, the apply still commits, and Stripe's retry is answered as a duplicate.

Subscription webhooks are ordered **per Stripe subscription**. A plan and a Checkout-bought recurring add-on are separate subscriptions, so `WithSubscriptionEvent` rejects an event only when it is older than the newest one applied for that same subscription (`profiles.stripe_subscription_event_marks`). `profiles.stripe_subscription_event_at` remains the profile-wide, forward-only stamp the reconciler uses to find quiet subscriptions.

`POST /api/billing/addons` and `DELETE /api/billing/addons/{offer_id}` both run under the per-profile lock subscription webhooks apply under (`WithSubscriptionEvent`), so a webhook holding an older snapshot cannot write a removed add-on back as active; a webhook queued behind the lock re-fetches the subscription. `POST /api/billing/addons` attaches a recurring add-on to the plan subscription only while it is `active`: a trial covers every item on its subscription, so during a plan trial the purchase goes to its own Checkout subscription, billed at once. `DELETE /api/billing/addons/{offer_id}` deletes an attached add-on's item (Stripe prorates) and ends access at once. A Checkout add-on is its own subscription, so it is set to cancel at period end and keeps access until then (the response carries `cancel_at_period_end: true`, and Stripe's deletion event closes the row); adding it back before then lifts the scheduled cancel. A row stored without its Stripe item id is matched to its item on the subscription it names; one that names no subscription answers `409` (manage it in the billing portal or through support) instead of ending access while Stripe may still bill.

Closing or suspending an account cancels **every** Stripe subscription billing it: each distinct `billing.subscription_items.stripe_subscription_id` that Stripe has not ended, then the plan subscription. If any cancellation fails, or the add-on subscriptions cannot be read, the closure or suspension fails rather than leave an inaccessible account being charged.

`/api/billing/me` reports meters it could not read in `unavailable_balances` rather than omitting them, because an absent key reads as `0` — that is "unknown", not "exhausted". Spend is enforced server-side regardless. Period allowances (`sandbox_runs`, `debug_traces`, `ai_requests`, `printable_pack_exports`, `timed_assessment_starts`, `certificate_claims`) are read through `AllowanceFor`, the claim-then-balance read the spend path makes, so a new period shows its fresh allowance rather than the last period's leftover. Standing counts (`interview_boards`, `booking_links`, `board_guests`) have no ledger: their usage is the rows the owning surface counts, so `/me` lists them in `unavailable_balances` and `/usage` leaves them out.
The response includes `profile_id`; the client discards plan, grant, and admin data if it belongs to a different account than the current auth profile.
If active add-ons cannot be read, `/api/billing/me` fails rather than reporting an empty add-on list; the billing UI shows a retry state and blocks checkout while account holdings are unconfirmed.
`/api/billing/usage` returns an error when balances or ledger history cannot be read, rather than reporting zero or empty history. Unlimited meters report balance and limit as `-1` with zero used, without a balance read.

## Enterprise plan

A company buys seats and everyone in it has Pro. The owner sells it at `/enterprise`, the company runs it at `/enterprise/manage`, and an invited person joins at `/enterprise/join`.

**Price.** `billing.seat_prices` holds one row per cycle: the price per person, the fewest seats a company can buy, and `price_cap_seats`. The total is `min(seats, price_cap_seats) × unit_cents`, so it stops rising at the cap, and a company paying for that many seats may add any number of people. The migration seeds $17 a month and $79 a year per person, at least 2 seats, capped at 100 seats ($1,700 a month or $7,900 a year). Nothing is on sale until the owner puts a cycle on sale in the console's [Company Plans module](../web/src/surfaces/platform/admin/modules/companies/README.md), which creates the matching Stripe price; until then `/enterprise` shows an email address instead of a price. A company keeps the price and cap it bought under.

**Company.** `billing.company_accounts` is one company and its subscription. It has its own Stripe customer, so a buyer's personal plan and the company's plan never share a card or a portal. `company_members` keys on the profile, so a person belongs to one company at a time, with the role `owner`, `admin` or `member`. Owners and admins manage seats, people, invitations and payment. An admin can hold the role without using a seat.

**Who gets in.** An admin invites people by email, or lets everyone with a verified address at the admin's own domain join (`auto_join_domain`). Shared mailboxes are refused: free mail in every country (gmail.com, yahoo.de, hotmail.it) and the addresses internet providers hand out (comcast.net, t-online.de, wp.pl), from `identitykit.IsWebmailDomain`. A company that gives no Pro gives its domain up to the first company that asks for it. Nobody joins a company while it gives no Pro. An invitation lasts 30 days, reserves a seat while it is open, and can be accepted from any account, because people often sign up with another address than the one their company knows. Signing in with the invited address claims the seat without opening the link. The claim runs on every profile load, so it waits at most a second for a company busy with Stripe and tries again on the next load. Someone who left or was removed is not added back by their domain; a new invitation is needed (`company_exclusions`).

**Access.** A seat is a second source of Pro. It never writes the member's own `plan_id`, status or Stripe ids: database triggers copy the company's `access_until` into `profiles.company_access_until`, and `EffectivePlanIDAt` reads a live date there as Pro whatever the person's own subscription says. `/api/billing/me` reports it as `company_access_until`. A member who also pays for Pro is told on the billing page that they can cancel their own plan.

| Company subscription | Members have Pro until |
|---|---|
| `active`, `trialing` | The paid period's end plus 5 days, so a late renewal webhook locks nobody out |
| `active`, set to cancel | The paid period's end |
| `past_due`, `unpaid` | 14 days after the first failed payment, or the period's end if that is sooner |
| Anything else, or a full refund or dispute of the charge for the current period | Now |

Money back for an earlier period, or for the top-up that paid for added seats, leaves access alone; the operator is still alerted about every dispute. Seated members lose that period's job-apply credits when the company's access ends this way.

**Seats.** Adding seats charges the difference at once, and the seats open only when that payment succeeds; a period that gives no Pro sells none. Removing seats credits the next invoice and cannot go below the seats in use, or below the fewest the cycle sells (`min_seats`, or the company's own count when it bought fewer). Above the cap nothing more is charged.

**Buying again.** A company whose plan ended keeps its people and may buy again. It must buy a seat for everyone who still has one, or reach the cap, so a small plan never turns Pro back on for a large company.

**Stripe.** Checkout puts `kind=company` and the company id on the session and subscription. `CompanyPlans.applyWebhookEvent` sees every event first and claims those, by metadata or by customer; the rest go on to individual billing. A claimed event re-reads the subscription from Stripe under the company's row lock, so events may arrive in any order, and the billing reconciler re-reads companies Stripe has been quiet about; one it cannot read waits a day before the next try. A company opens one checkout at a time: under a per-company lock, checkout, deleting a draft, and closing an owner's account each close the open sessions and ask Stripe whether the company already pays, because that webhook may be late. If it does, the plan is recorded and the request refused. Managers hear about a failed payment on Stripe's first and last attempt, the operator on the first.

**Companies that pay by invoice.** The owner adds them in Company Plans with a seat count (or no limit) and a last day. No Stripe object is created; access ends with the last day.

When an owner closes their account, the longest-standing admin who is not suspended becomes the owner. When the last owner or admin who can sign in is suspended or closes their account, the plan stops renewing: at once if nobody else is in the company, otherwise at the end of the paid period, with an alert to the operator. Lifting the suspension gives their place back. Once a plan has ended its owner may leave, and an admin takes over. Staff can give a company nobody runs an owner from Company Plans: someone already in it takes over at once, anyone else is invited.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/enterprise/pricing` | Seat prices on sale (public) |
| POST | `/api/enterprise/checkout` | `{ company_name, seats, interval, expected_unit_cents }`: returns the Stripe Checkout `{url, session_id}` |
| GET/PATCH/DELETE | `/api/enterprise/company` | The caller's company, its name and email domain, or an unpaid draft to discard |
| POST | `/api/enterprise/company/seats`, `/api/enterprise/company/portal` | Change seats; open the Stripe portal for the company |
| POST/DELETE | `/api/enterprise/company/invitations[/{id}[/resend]]` | Invite, resend, cancel |
| PATCH/DELETE | `/api/enterprise/company/members/{id}` | Change a role or seat; remove a person (or leave) |
| POST | `/api/enterprise/invitations/preview`, `/api/enterprise/invitations/accept` | Read and accept an invitation (the token stays in the body) |
| GET/PUT, GET/POST/PATCH | `/api/admin/enterprise/pricing`, `/api/admin/enterprise/companies` | Owner console: seat prices and companies |
| POST | `/api/admin/enterprise/companies/{id}/owner` | `{ owner_email }`: give a company without an owner one |

## Access tiers

| Viewer | Learning | Account-linked state |
|---|---|---|
| Guest | All Easy problems and the 24-problem Free Practice Plan (Python reference solutions, Doodles, and Memory Rooms), Junior company playbooks, read-only statement previews on Medium and Hard problems, all 25 Memory Gallery Tour room showcases, and supported browser-local plain runs; progress, notes, drafts, and review history saved in this browser | Sign in free to open every Medium and Hard problem, keep bookmarks and tags, use one scheduling link, or start a live board |
| Signed-in Free | Full problem library across Easy, Medium, and Hard with Python reference solutions, Code Insights, Doodles, Memory Rooms, Free Practice Plan, Junior company playbooks, a daily taste of hosted runs (3/day), one scheduling link, and one active board with one guest | Bookmarks, tags, profile, and Jobs settings follow the account; learning and appearance stay in this browser (`personalization` is Pro) |
| Pro | Free experience plus learning saved to the account on every device (or kept on one device), Go/Java solutions & multi-language replay, Debug Trace (hosted + browser-local JS), Game Dojos, curated practice plans & company problem sets, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, capped hosted execution and verified submissions, AI Coach, larger live collaboration, and managed Jobs tools | Live limits come from the billing catalog |
| Legacy Starter subscriber | Free learning and existing Starter allowances (without the six Pro-only features moved by `20261220033129_pro_gate_six_features.sql`) | Existing subscription renews under its own plan |

Release flags may still hide unfinished features. Content publication and hidden judge cases remain separate from subscription access. `EffectivePlanIDAt` handles active, trialing, comp, dunning, and lapsed subscription status. Basic account management and deletion are not learning entitlements.

## How many jobs per subscription?

Edit grant rules:

```sql
-- Example: raise Starter to 25 applies / cycle
update billing.grant_rules
set amount = 25
where source_kind = 'plan' and source_id = 'starter' and entitlement_key = 'job_applies';
```

Or use Admin → Billing Catalog → Grant rules. Cache refreshes within ~2 minutes (or restart the API).

## Buy more applies

Apply-credit packs are no longer sold or granted on pad. The public offer catalog hides offers that grant `job_applies`, and offer checkout or add-on attachment refuses them. Leftover Stripe credit-pack Checkout sessions fail fulfillment (`ErrCreditsMovedToJobs`) so the webhook claim is released and Stripe retries instead of ACKing an empty grant.

Linear Jobs owns the apply-credit ledger, plan defaults and operator descriptions in `linear-job/backend/access/catalog.go`. The embedded host registers them at startup. Live grant rules take precedence over the defaults.

## Add a new paid service (no deploy)

1. **Service** — `POST /api/admin/billing/services` `{ id, name, description, sort_order, active: true }`
2. **Entitlement** — `PUT /api/admin/billing/entitlements/{key}` with `kind: flag|meter`, `service_id`, `reset_period`
3. **Grant rules** — attach the entitlement to plans/offers via `POST /api/admin/billing/grant-rules`
4. **Offer** (optional) — `PUT /api/admin/billing/offers/{id}` with Stripe price
5. **Paywall** (optional, for courses) — `PUT /api/admin/billing/paywalls` `{ ref_type, ref_id, required_offer_id }`
6. Gate the API with `entitlement.Require` (flags, including grants and add-ons) or `entitlement.SpendAllowance` (meters); content paywalls go through `ContentAccess`. The plan-only `billing.RequireFeature`/`HasFeature` shims are gone: they ignored grants and add-ons.

Frontend: use `useEntitlementsContext()` (`can(key)`, `meter(key)`, `hasContent(refType, refId)`) and `<Paywall entitlement={key} />` from `@linearbits/shared/billing`. No TS union change required (`EntitlementKey` is `string`).

## Key APIs

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/billing/catalog` | Services, entitlements, plans, offers |
| GET | `/api/billing/me` | Resolved flags, limits, balances, content, add-ons |
| GET | `/api/billing/usage` | Meter usage, `meter_meta` (`period`, `resets_at`), `standing_limits`, and `ledger` (`?surface=learn\|jobs`, `?meter=`) |
| POST | `/api/billing/checkout` | `{ kind: 'plan'|'offer', id, interval?, quantity?, ui_mode?: 'hosted'|'embedded', promo_code? }` — hosted returns `{url,session_id}`; embedded plan checkout returns `{client_secret,session_id}`; an unusable promo code answers **422** `{error, reason}` |
| GET | `/api/billing/promo-codes/{code}` | Public promo preview: `{valid, trial_days, headline, …}` or `{valid:false, reason, message}`; 404 only for a malformed code |
| POST/DELETE | `/api/billing/addons` | Add recurring offer (attaches to an active Stripe sub, else Checkout `{url}`) / cancel (a Checkout add-on at period end) |
| GET | `/api/admin/billing/catalog` | Full admin catalog including grant rules + paywalls |
| GET | `/api/admin/billing/users/{id}/history` | Customer subscription events, grants, promo redemptions, and meter ledger |
| GET | `/api/learning/tokens` | Token balance, allowance, rollover ceiling, prices, live unlocks (claims the month) |
| POST | `/api/learning/tokens/spend` | `{ action_key, target_id, expected_cost? }` — debits and unlocks atomically; **402** when short, **409** for a changed confirmed price |

## Migrations

- `003_identity_and_access.sql` — the profile-side billing columns and companions: `profiles.billing_price_book`, `profiles.stripe_subscription_event_marks` (the per-subscription out-of-order guard for Stripe subscription events), `profiles.subscription_cancel_at_period_end` and `subscription_cancel_at` (written from plan subscription webhooks; see [Cancel step](#cancel-step-and-funnel-facts)), `profiles.access_revoked_through`, `profiles.past_due_since`, the `terms_acceptances` history, `public.referral_program`, and the analytics tables (`analytics_integration_configs`, `analytics_alert_rules`, `analytics_telemetry_logs`) with the composite billing/engagement query indexes (`product_engagement_events_name_time_idx`, `billing_subscription_events_profile_time_idx`)
- `005_billing_and_revenue.sql` — the `billing` schema: services, entitlements (`rollover_cap_periods`), plans and normalized cycle rows, `billing.plan_price_aliases` (archives displaced Stripe IDs for webhook lookup; a trigger keeps the plan-level monthly amount and trial length as read-only projections of the Standard month cycle), the second `access` price book with `billing.price_book_countries` and its deferred activation triggers, `billing.token_prices` and `token` as a `billing.grants` source, offers, grants, meters, paywalls, `billing.promo_codes` and `billing.promo_redemptions` (see [Promo codes](#promo-codes)), `billing.stripe_webhook_events` (`dismissed_at`/`dismissed_by`; see [Operator alerts](#operator-alerts)), `billing.checkout_starts`, `billing.refunds`, `billing.subscription_events`, `billing.subscription_items.past_due_since` with the 14-day dunning cap triggers (see [Subscription status and access](#subscription-status-and-access)), `billing.erp_revenue_postings` (the ledger of billing money movements booked in the ERP; see [ERP revenue postings](#erp-revenue-postings)), and the cross-domain `billing.unified_revenue_ledger` view (`GET /api/admin/billing/unified-ledger`)
- `billing/002_billing_defaults.sql` (and `platform/002_platform_defaults.sql`) — the seeded catalog: the Free/Starter/Pro plans, the Standard Pro cycles (`$7/week`, `$17/month`, `$79/year`; month and year carry `trial_days = 7`, week stays 0) and the Access cycles (`$2/week`, `$6/month`, `$30/year`, `trial_days = 0`), every cycle row shipping inactive until its Stripe Price is attached, the 72-country price-book snapshot, the inactive learning token prices, the initial grant rules (`personalization` is Pro plus legacy Starter; `premium_content` later scoped to Pro only), the inactive top-up offers, and the default `entitlement_denied_count` alert rule
- `20261214043754_easy_only_free_problems.sql` — revokes `premium_content` from Free and legacy Starter, adds default `premium_content` (`preview = true`) paywalls to non-Easy problems while clearing plan-only locks on Easy problems, replaces `free-practice` with 24 Easy problems across 16 courses, and updates `site_config.freeAccess` (`guestTasteCount: 24`, `difficulties: ["Easy"]`, `guestPreview: true`) plus Free/Pro copy
- `20261218022800_open_problem_library_and_solutions.sql` — grants `premium_content` and `scheduling` to Free and legacy Starter, sets Free `debug_traces` to 3/day (`20261220033129_pro_gate_six_features.sql` sets it back to 0), deletes plan-only `premium_content` problem rows from `billing.paywalls` (preserving offer-backed rows), widens customized `siteLayout.freeSolutionLanguages` to all four standard languages (`20261220033129_pro_gate_six_features.sql` narrows it to Python), clears `run_passed_assisted` and `solution_viewed_at` on `public.problem_progress`, and updates Free/Starter/Pro plan catalog and Help copy for the open problem library
- `20261218221333_pro_entitlements_and_streak_freezes.sql` — registers dedicated Pro-only `company_loops` and `depth_rooms` flags (re-gating Mid/Senior company loops, exact company frequency/recency, Tech Prep timed drills/incidents, and Depth Rooms away from `premium_content`) and registers the DB-driven `streak_freezes` monthly meter (Free 1, Starter 1, Pro 4), syncing `public.plan_catalog.features` on Pro
- `20261220033129_pro_gate_six_features.sql` — makes `debug_trace`, `extra_solutions`, `games`, `timed_assessments`, `printable_packs`, and `plans` strictly Pro-only (removed from both `free` and legacy `starter`), zeroes `debug_traces`, `timed_assessment_starts`, and `printable_pack_exports` on `free`/`starter`, narrows `siteLayout.freeSolutionLanguages` to `["python"]`, and updates `billing.plans`, `public.plan_catalog`, and Help CMS copy (while keeping the 24-problem Free Practice Plan and Junior company playbooks open in-app)
- `20261214114248_billing_drop_legacy_plan_price_columns.sql` — drops the plan-level `price_cents_annual`, `stripe_price_id` and `stripe_price_id_annual` mirrors and the one-time Standard Pro cutover machinery (`billing.reconcile_pro_legacy_price_amounts`, its triggers and `billing.plan_price_cutovers`)
- `20261220185027_billing_company_plans.sql` — the [Enterprise plan](#enterprise-plan): `billing.seat_prices` (seeded, off sale), `company_accounts`, `company_members`, `company_invitations`, `company_exclusions`, and `profiles.company_access_until` with the triggers that write it
- `20261221133857_jobs_daily_job_limit.sql` — registers the `tracked_jobs` meter with its Free, Starter and Pro grants, and names the limit in the Help answers about Free and Pro.
- `20261201013502_platform_fk_indexes_and_hardening.sql` — supporting indexes for every single-column foreign key in the `public`, `linear_job`, and `billing` schemas, and the drop of indexes that duplicate a wider one's leading prefix

Catalog cents alone do not change what Stripe charges. A repriced cycle must stay inactive until its matching Stripe Price ID is attached; activate the cycles together so the public amount and Checkout amount cannot split. The billing schema stores displaced IDs in `billing.plan_price_aliases`; the plan-level amount is a derived projection that admin writes cannot change. Historical aliases are reverse-lookup-only for existing subscriptions and are never checkout destinations. If the normalized cycle set is incomplete, the paid plan is withheld and checkout fails closed rather than showing an older price.

Verify every Stripe ID against the same live/test mode and Pro product and preserve the old Price objects. Pro subscribers use the isolated Standard or Access configuration described below; Standard non-Pro subscribers such as Starter continue using Stripe's preexisting default portal so this Pro-only change does not alter their management path. The portal remains the only path for an existing subscriber because checkout rejects them with `ErrAlreadySubscribed`. Grandfathered subscribers stay eligible through their product, not their price. Plan price IDs come only from `billing.plan_prices` and the alias table; there are no plan price-ID environment variables.

Checkout opens only when `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_URL`, and `STRIPE_PORTAL_CONFIGURATION_STANDARD` are all set (`Handler.CheckoutEnabled`). The portal configuration is a prerequisite even for Standard-only sales: every Pro subscriber manages their card and cancels through it, and the portal route refuses a Pro account without one. `/api/billing/catalog` reports `checkout_enabled: false` until it is set. A missing or shared `STRIPE_PORTAL_CONFIGURATION_ACCESS` never disables Standard checkout: it logs a configuration error at boot and only withholds Access-book Pro. Every checkout, customer, portal and trial-history Stripe call is bounded by `stripeCallTimeout` (7s).

Existing subscribers can still open the customer portal when webhook verification is temporarily unconfigured: portal access requires the Stripe key, app URL, a stored subscription, and the relevant portal configuration for Pro. A customer with no live plan subscription but a recurring add-on Stripe still bills (`ListBillableAddonSubscriptionIDs`) opens the Standard non-Pro portal, so they can update the card, read invoices and cancel there. `/api/billing/me` reports `portal_available` only when those local prerequisites are present.

A Pro portal session runs on the pinned configuration only after `validatePortalConfigurationForBook` proves it switches between exactly the book's three visible, Stripe-backed cycle prices, because a cycle switch bills a proration. When that fails (an operator hid a cycle, a price lost its Stripe ID, or the Stripe configuration drifted), the portal does not refuse: it opens on the configuration's price-locked twin, the same one the `billing` freeze uses (`frozenPortalConfiguration`), so members can still cancel and update their card, and it pages `billing.portal_validation.<book>`. Cycle switching returns once validation passes again. The twin copies the live configuration's return URL, branding, cancel mode, cancellation reasons and customer updates, and is tagged with a fingerprint of them (`linearbits_frozen_fingerprint`); a twin whose fingerprint no longer matches the live configuration is not reused, and a fresh one is created.

Learn plan checkout uses **Stripe Embedded Checkout** (`ui_mode=embedded`). The Learn SPA needs `VITE_STRIPE_PUBLISHABLE_KEY=pk_…` (build-time). Fulfillment remains webhook-driven (`checkout.session.completed`). Offer checkout stays hosted redirect. Job apply-credit checkout is not served by pad.

In Learn, save actions open sign-in for guests and the Pro chooser for signed-in Free members. The chooser renders only catalog-confirmed cycles, then Embedded Checkout; saved access is granted after webhook fulfillment. If live catalog pricing is unavailable, plan checkout stays disabled. Learning content and tools do not route through checkout.

## Promo codes

A promo code is a free trial on a plan Checkout, not a Stripe coupon: the session gets
`trial_period_days` and `payment_method_collection=always`, so the customer enters a card, pays
nothing for the trial, and renews into the paid cycle unless they cancel in the portal first. The
owner creates codes in the console's Growth module ([ADMIN-CONSOLE.md](ADMIN-CONSOLE.md#growth-promo-codes-and-referrals)).

- **Tables.** `billing.promo_codes` stores the code upper-case (unique on `upper(code)`)
  with its trial days, eligible plans and cycles, new-customers-only flag, redemption cap,
  per-customer limit, optional start/end, campaign label and `archived_at`.
  `billing.promo_redemptions` records each use: `started` when a Checkout session is created,
  `trialing` on `checkout.session.completed`, then `converted` when the subscription first turns
  `active` or `canceled` if it is deleted while trialing — never backwards. A `started` row older
  than 24 hours reads as expired. When one of a customer's Checkouts becomes the trial, their other
  `started` rows for that code expire; a new Checkout with a code expires the same customer's older
  open session at Stripe (one live promo Checkout per person); and a subscription already recorded
  never gets a second row. Webhook bookkeeping failures are logged and never fail the event.
- **Preview.** `GET /api/billing/promo-codes/{code}?plan_id=&interval=` is public (both parameters
  optional), answers 200 for any well-formed code with `valid` and either the offer or a `reason`
  (`unknown`, `inactive`, `not_started`, `expired`, `exhausted`, `plan_not_eligible`,
  `interval_not_eligible`, `already_used`, `not_new_customer`), and shares the 30-per-minute
  per-address token budget. A store error answers 503.
- **Checkout.** `promo_code` applies to `kind: 'plan'` only. The trial is the longer of the plan
  cycle's own trial and the code's. "New customer" means no stored subscription, no purchases and no
  paying or trialing subscription events, plus Stripe's own subscription history at checkout; if
  Stripe cannot be asked, checkout answers 503 instead of dropping the trial. Capacity counts
  trialing, converted and canceled redemptions plus `started` ones younger than 24 hours (once per
  profile, never against the person checking out, and not for a profile that already holds a
  trial or paid row for the code). A promo checkout turns Stripe's own
  promotion-code field off, so a coupon cannot stack on the free period. The session and the
  subscription carry `promo_code` and `promo_code_id` metadata, and the Stripe idempotency key
  includes the code.
- **Learner side.** `?promo=CODE` on any page is kept for seven days and cleared after a confirmed
  purchase or a refusal. The pricing page, the landing pricing band (when a code was carried in) and
  the upgrade dialog show a collapsed "Have a promo code?" field; a valid code relabels the Pro call
  to action ("Start free month"); the profile billing section and the problem-access dialog do the
  same. The billing section offers the field to any member with no live paid or included plan and
  no Stripe subscription that checkout would refuse (`promoCodeOffered`): a gift that lapsed still
  reads `subscription_status: comp`, and that no longer hides it. A parked code counts as pending from the first render, so a guest's checkout resumed after
  sign-in waits for the re-check, and a queued checkout whose code no longer applies to the signed-in
  account is dropped with a notice rather than opened at full price.
- **Admin routes** (`/api/admin/growth/promo-codes`, owner-only): list with derived status and
  per-code stats, create (201; a missing code is generated; a retried `Idempotency-Key` answers 200
  with the first code), patch (the code is immutable), archive, restore, per-code redemptions, and
  the windowed `overview?days=7..365`. Plan ids must exist in `billing.plans`; `free` is refused.
  Audit actions `growth.promo_*` on resource `promo_codes`. Erasure clears `profile_id` on
  redemptions after the learner export includes them.

## Cancel step and funnel facts

Accepting the discount save offer clears a pending end-of-period cancellation in the same Stripe update that applies the coupon, so the plan remains active for future billing periods.

The yearly save offer appears only for a subscription whose stored billing interval is weekly or monthly. A yearly or unknown interval cannot claim another yearly switch, and the client waits for the live offer response before showing it.

Cancelling at period end in the portal is stored on the profile (`subscription_cancel_at_period_end`, `subscription_cancel_at`) from every plan subscription webhook and reset when the subscription clears. `GET /api/billing/me` returns `cancel_at_period_end` and `cancel_at` (when access ends); the billing section then shows "Cancels on <date>" and **Resume or manage** instead of **Cancel plan**, and the admin user billing panel shows the date.

Billing lifecycle mail (`internal/domains/commerce/billing/lifecycle_email.go`: trial ending, payment failed, a delayed Checkout payment that failed (`checkout.session.async_payment_failed`), subscription ended) links to Learn's billing section, `APP_URL/profile#billing`. The "subscription has ended" mail goes out only when the deleted subscription was the profile's recorded plan subscription and the account no longer has an effective paid plan afterwards: deleting a duplicate, add-on or stale subscription while Pro continues sends nothing.

Cancellation itself stays in the Stripe customer portal. Before the hand-off, the profile page's **Cancel plan** step (`web/src/surfaces/commerce/billing/section/CancelPlanDialog.tsx`) asks one closed reason (`too_expensive`, `not_using`, `missing_feature`, `done_interviewing`, `other`) plus an optional note (500 chars) and offers a yearly switch or a discount. `POST /api/billing/cancel-intent` (`internal/domains/commerce/billing/cancel_intent.go`) records the answer as a `cancel_intent` row in `billing_subscription_events` and, for `offer: "discount"`, applies `STRIPE_SAVE_OFFER_COUPON` to the live subscription from the next invoice; `GET /api/billing/cancel-offers` tells the dialog which offers the deployment can honour. A failed feedback write never blocks the portal. Every plan checkout session the API creates is also recorded in `billing_checkout_starts`, so the admin **Paid funnel** (`internal/domains/admin/admin/funnel_metrics.go`: signups → activated → hit the daily run limit → reached checkout → paid, churn over the paying base at window start, cancel reasons) is built from server rows and not from consent-gated browser analytics. No earlier than one week after a Pro plan ends, `internal/domains/learning/learndrip/lifecycle.go` sends one win-back mail (`learning_winback_offer`).

Canonical SQL migrations live in `backend/db/migrations/`; apply with `./scripts/migrate-db.sh`.

## Regional Access pricing

A second Learn Pro **price book** (`access`) for FY2027 low / lower-middle-income countries. Entitlements are identical to Standard Pro; only the USD base price and Stripe/portal wiring differ. Non-Pro plans stay on Standard even in Access markets.

Country is accepted only from a trusted Cloudflare edge header (`X-LinearBits-Country` plus `EDGE_PROXY_SECRET`). A missing, spoofed, or untrusted country fails closed to Standard. The public catalog is `private, no-store` with `Vary: X-LinearBits-Country`. Learn checkout sends `expected_price_book` and `expected_price` (`price_cents` in minor units and `currency`). Changes to the book, amount, or currency return **409 `pricing_changed`** before opening a Stripe session. An automatic checkout after sign-in also checks the original selection against the current catalog. Each cycle displays and submits the currency from its own price row. Savings comparisons require matching currencies.

Access stays off until all of these are true:

1. The seeded catalog (`billing/002_billing_defaults.sql`) is applied (72-country snapshot + inactive `$2/$6/$30` rows).
2. Six Stripe Prices exist on the **same** Pro product (`$7/$17/$79` Standard and `$2/$6/$30` Access). Readiness checks each Stripe Price's `unit_amount` against its catalog row's `price_cents` and requires every Access cycle to cost less than the Standard one, so a reprice needs new Stripe Prices and catalog rows, not a code change. The catalog serves the last good readiness verdict while an expired one refreshes in the background, and each Stripe read in that refresh has its own 7s bound.
3. Two Customer Portal configurations exist, each listing **exactly** that book's three prices.
4. API env: `EDGE_PROXY_SECRET`, `STRIPE_PORTAL_CONFIGURATION_STANDARD`, `STRIPE_PORTAL_CONFIGURATION_ACCESS`.
5. Confirm no pre-206 API or admin binary remains. Do this before activation: an older catalog reader does not understand price books and can expose active Access rows through its shared-cacheable response.
6. Admin activates all three Access cycles in one transaction (`PUT /api/admin/billing/plans/pro/prices/access/{interval}`), then flip `REGIONAL_ACCESS_PRICING_ENABLED=true`. If the flag is enabled before Access is ready, eligible countries receive an Access context with Pro withheld rather than a Standard fallback.

Existing Access subscribers keep their stored `billing_price_book` and portal even when new-sale selection is off. Country-list updates are a new migration (the snapshot is not an admin API).
After Access activation, do not roll back to a pre-206 binary. Roll back new sales only by disabling `REGIONAL_ACCESS_PRICING_ENABLED`; the admin API rejects deactivation or deletion of an active Access book so its three portal candidates remain available. Keep used Access Prices and both portal configurations available for renewals and subscriber management.

## ERP revenue postings

Billing stays the source of truth; the embedded ERP keeps the books. A poster in `backend/internal/domains/enterprise/erpbridge` (`revenue_poster.go`, worker `erp-platform-revenue-poster`, every minute) reads billing's tables and its own ledger `billing.erp_revenue_postings`, never the webhook path, so a slow or failing ERP cannot delay or change what a webhook does.

- **What is booked.** Each tick enqueues one ledger row per `billing.purchases` row with a Checkout Session and an amount (`kind = charge`, keyed by the session id, amount and the offer's currency), and one more when the purchase is `refunded` (`kind = refund`, the full amount). Charges are booked before refunds.
- **How.** `erp.Runtime.PostPlatformRevenue` books in the company named by `ERP_PLATFORM_REVENUE_TENANT_CODE` / `ERP_PLATFORM_REVENUE_COMPANY_CODE` (default `LINEARBITS` / `LB-PLATFORM`, the LinearBits Platform company, see [Database](DATABASE.md#erp-seed-data-and-the-linearbits-tenant)) through finance's own entity services: the customer by email (created and linked to the member's account in the tenant when there is one), an issued sales invoice and a completed card receipt for a charge; for a refund, the charge's receipt is voided, a credit note for the refund credits the invoice, and what the customer keeps is received again, so revenue and card clearing are both net of the refund and every journal balances. A Stripe id books once (`invoices.external_ref`); a repeat returns the first booking. An invoice whose total would differ from the charge (the company adds tax on top) is refused rather than booked wrong.
- **Failures.** A refused posting records `last_error` and retries after 1, 2, 4… minutes, at most every 6 hours. While the company is missing, ambiguous or has finance off, or the ERP is not mounted, the poster logs one line and idles without spending attempts. `ERP_PLATFORM_REVENUE_ENABLED=false` turns it off; `ERP_PLATFORM_REVENUE_SINCE=YYYY-MM-DD` leaves older purchases out.
- **Not booked yet.** Subscription renewals and first subscription payments: billing records no paid amount for them (`invoice.paid` is not handled and `billing.stripe_webhook_events.payload` is not stored), so there is nothing to post until billing records paid invoices. Partial and admin refunds in `billing.refunds` name a Stripe charge billing cannot tie to a purchase, so only purchases billing marks refunded are reversed. The Admin **Billing → Unified Ledger** view (`GET /api/admin/billing/unified-ledger`) unions Pad Stripe revenue and ERP SaaS invoices from `billing.unified_revenue_ledger`.

ERP invoice and credit-note lists show the source as "Linear Learn · Stripe".

## Backend package

`backend/internal/domains/commerce/entitlement` — registry cache, `Resolve`, meters, tokens, admin grants and the
engine-bound require helpers. Billing Stripe I/O stays in `internal/domains/commerce/billing`.
`backend/internal/platform/entitlementkit` holds what other domains share without importing commerce: the flag,
meter and token keys, `ResolveOptions`, `Resolved`, `Allowance`, `UnlockHint`, `Require` and `LimitReachedBody`,
and the `Resolver` and `UpgradePlanner` interfaces the engine implements. A domain that only checks a flag or
meters an allowance declares an interface over those and lets `internal/app` pass the engine.
