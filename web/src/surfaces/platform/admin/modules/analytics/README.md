# Product Analytics (`/admin/analytics`)

What each number means. The tab help in `analyticsTabs.ts` summarises this methodology; console
access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

`/admin/analytics` uses the Analytics view grant. It reports daily, weekly, monthly, or custom
windows up to 90 days, with problem, pattern, and plan filters on relevant content rows. Account
totals, active users, DAU/WAU/MAU, and cohorts remain global to the selected window; feedback uses
matching target IDs or tags when content filters are set. Active users combine consented, signed-in
engagement events with server-recorded learning activity; sessions and navigation come only from
consented events. Consented guest onboarding events are accepted for the room-to-finish funnel.
Session minutes span the first to last observed event and are not time-on-page. Run verdicts and
problem submissions are client-observed; verified solves come from consumed judge challenges.
Feature adoption divides eligible adopters by consented active users whose plan includes the
relevant feature. New events store the authenticated plan at arrival; older events fall back to the
current plan, and catalog changes are not versioned. The room report includes zero-visit published
problem rooms and intentionally omits average room open time. Its room-to-code and room-to-solve
counts use a seven-day same-problem window. Pattern filters use the problem catalog when a consented
event has no explicit pattern, so older problem opens and matching zero-visit rooms remain visible.

Published learning templates include server-saved followers, marked items, average progress,
inactive followers, and verified solves on plan problems. Visible card impressions are tracked
before a learner saves a plan. Views and server-created followers have different consent
populations, so their ratio is not shown as conversion. Plan run starts and finishes only describe
moving through the runner, not completing every item. Mature weekly signup cohorts show seven-day
run and verified solve activation. Collaboration and interview metrics come from server sessions and
approved participants. The Content tab groups library track/category/lesson selections, Big O panels
and 3D city rooms, alphabet tools, 3D rooms, and patterns. Section entrances, last-observed screens,
one-hour coding follow-up, and three-section navigation paths are observational. Scheduling means
personal availability and booking links: views use consented events, while booking creation,
due/completed/canceled/no-show status, upcoming confirmed reservations, and returning known bookers
use the booking table. Due excludes future booking end times, even when a custom reporting period
extends beyond today. Historical status is not versioned. The application has no saved
study-schedule completion record to report.

The Feedback tab groups reports by kind, severity, explicit duplicate link, and normalized topics
inferred from submitted feedback and target context. Suggested actions include affected feature,
frequency, impact, priority, and direct evidence links; related topics are triage groups rather than
confirmed duplicates, and root causes remain unverified. Owners can enable weekly and monthly digest
mail to the recipients and send time already configured for the platform report. Each recipient and
closed period has one durable delivery key; both digests start disabled. `APP_URL` or
`PUBLIC_APP_URL` supplies direct links to the underlying feedback records; automatic delivery stays
unavailable without one. Nonproduction automatic delivery follows the platform report's QA gate.
Owners can review the count of verified accounts that opted into product updates, then queue a text
announcement. Starter templates live in `public.admin_product_update_starters` with portable
`{{APP_URL}}` placeholders resolved per deployment, editable inline from the composer (owner only).
**Browse all** adds a library of ready updates and the operator's own saved ones. The library lives in
code twice, in `productUpdateTemplates.ts` and `product_update_starters.go`, and
`productUpdateParity.test.ts` fails when they differ. Starters are filled by the shared template engine;
a starter's unanswered `[[blank]]` stays visible in the draft and stops it from being queued. The
browser preview and the Go email body are both checked against `engagement/testdata/product_update_render.json`.
The notification outbox checks each recipient's preference again before delivery.
Learners manage product updates and weekly progress summaries independently in Profile; both start
off, and every message carries an unsubscribe link. Weekly progress counts complete UTC days and
sends after Monday 09:00 in the learner's selected time zone. The Email tab reports current
subscribers, opt-in and opt-out transitions, unsubscribe actions, and delivered, failed, and
suppressed optional messages for product updates, progress summaries, and existing learning
reminders. Reminder preference changes and unsubscribe actions are recorded transactionally, so a
transition is read from that history rather than reconstructed from the latest preference row.

## Tables, exports and extra tabs

Analytics shows the server's metric definitions and comparison window. Every Analytics table sorts,
shows its row count and exports CSV (export surface `analytics_report`, Analytics view, audited
before the file is built). `/admin/analytics` also includes a **Monetization** funnel tab
(`paywall_view` / `lock_view` → `upgrade_dialog_view` → `checkout_start` → `purchase`, plus
`quota_wall_view` / `run_quota_exhausted`) and an **Integrations & Logging** tab
(`GET/PUT /api/admin/analytics/integrations` with `category`/`outcome`/`q`/`limit` filtering, live
public runtime propagation via `GET /api/analytics/config`,
`POST/DELETE /api/admin/analytics/alert-rules` with triggered-alert banner, backend
`analytics_telemetry_logs` (queued off the request path and written in batches; a full queue drops
rows rather than delaying the request; an hourly background prune keeps 90 days), and the zero-PII
live client Consent Mode v2 ring buffer). The other audited console CSV surfaces are listed in
[the console shell README](../../README.md#exports).
