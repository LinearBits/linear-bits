# Revenue and Billing Catalog (`/admin/billing`, `/admin/billing-catalog`)

Both modules are owner-only; the access rules are in
[docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md#what-each-role-actually-sees).
The billing model itself is in [BILLING-ENGINE.md](../../../../../../../docs/BILLING-ENGINE.md).

## Revenue

- **Revenue.** Refunds (every refund across customers, per-currency totals, CSV), Events (the
  subscription status-change feed) and Past due (the dunning queue, oldest first) panels, plus a
  90-day paying-accounts sparkline rebuilt from the subscription event log — accounts, not money.
  These panels are platform-admin only. Subscriber CSV export also needs the Users view grant.
- **Revenue.** Refunds, Events and Past due export CSV (current filter, up to 5,000, audited first).
  Empty ledgers disable export; a Past due search with no matches skips the audit and file. Past due
  search narrows the loaded page in the browser; the route has no `q`. The billing grants list has a
  Source filter (All, Admin, Purchase, Promo, Referral, Token unlock; default Admin) mapped to
  `source_kind`, and each row carries its source chip.
- Revenue ops includes ARR/trial conversion summaries, dunning grace countdowns
  (`grace_days_remaining`), and lazy-loaded customer timelines via
  `GET /api/admin/billing/users/{id}/history`.
- **Unified Ledger.** The **Billing** workbench includes a **Unified Ledger** channel wired to
  `GET /api/admin/billing/unified-ledger` (`billing.unified_revenue_ledger`, spanning Pad Stripe and
  ERP SaaS revenue).
- **Extend trial is for trialing subscriptions only.** The button appears only while the loaded
  status is `trialing`, asks for confirmation, and sends an `Idempotency-Key`. The API answers 409
  for any other status, because moving `trial_end` on a paying subscription starts a new trial; a
  retried key returns the first result instead of adding the days again.
- **Manual grants are keyed per intent.** Revenue's _Manual grants_ (also under Billing Catalog)
  sends an `Idempotency-Key` bound to the account, the entitlement or content reference, and the
  meter amount; the free-text reason is not part of it, so rewording before a retry keeps the key.
  The API stores it on the grant row (`billing.grants.operation_ref`). Confirming
  again after a lost response returns the first grant (`replayed: true`) without a second grant,
  meter credit, or audit row; a key reused for a different account or amount gets 409. A new intent,
  or the same one after a confirmed success, gets a new key and writes a new grant.
- **Plan overrides are owner-only.** The Revenue editor reads the billing record before showing a
  plan draft and requires the write response to echo the account, plan, status, and period end.
  Credit and Stripe operations are also owner-only. Linear Apps Admin routes Revenue links to this
  Learn editor so the two consoles share one billing flow.

## Billing Catalog

- **Billing Catalog is owner-only.** Catalog and token-price admin reads and writes, along with
  manual customer grants, are reserved for the platform owner. Linear Apps Admin links to this Learn
  editor. Pro cycle rows are edited per **price book** (`standard` vs Regional Access). Activating
  Access requires all three cycles (`week` / `month` / `year`) in one save; see
  [BILLING-ENGINE.md](../../../../../../../docs/BILLING-ENGINE.md#regional-access-pricing).
- **Pro features is the packaging matrix.** Billing Catalog opens on _Pro features_: every feature
  entitlement (a flag) is a row, every plan and add-on offer a switch, grouped by product area. It
  edits `billing.grant_rules` (`GET/PUT /api/admin/billing/plan-features[/{key}]`, body
  `{active?, plans?: {id: bool}, offers?: {id: bool}, reason}`) in one transaction with one
  `billing.plan_feature_update` audit entry, and refuses a reason-less save, a paid plan missing a
  feature Free keeps, taking `learn` off Free, and switching the policy rows (`learn`,
  `personalization`, `premium_content`) on or off. Each row says where its plan decision is enforced
  (API, app, both, or label only) and which Usage limits meters cap it — see
  [BILLING-ENGINE.md](../../../../../../../docs/BILLING-ENGINE.md#pro-features). Numeric allowances
  stay in _Usage limits_; which problems are Pro is _Content access_.

### Content access

- **Content access marks courses and problems Pro.** This owner-only view lists every course with
  its problems: a course switch (a course `premium_content` paywall makes every problem placed in it
  Pro, wherever else it is placed, unless the problem is in the curated free set) and a problem
  switch (the problem paywall; by default Easy problems start Free and non-Easy problems start Pro,
  and unrelated edits preserve manual overrides set here). The counts are what a signed-in Free member gets; offer walls and
  legacy item/topic rows are shown but do not count. Drafts save together with a required reason
  through `PUT /api/admin/learn/content-access`
  (`{courses?: [{courseId, isPro}], problems?: [{problemId, isPro}], reason}`) in one transaction
  and one `billing.content_access_update` audit entry with before/after. Admin reads and writes
  require the platform owner. Only plan paywalls are toggled here; a row that needs an offer is
  shown as sold separately and edited in _Paywalls_. Content Studio shows _Pro paywalls_ only to the
  owner.

### Token prices and learn-token wallets

Token price rows are **seeded by migration** and cannot be created from the console — `target_kind`
decides whether a spend writes an unlock grant, so an invented row could turn a consumable into an
unlimited unlock. `GET /api/admin/billing/token-prices` reads the database directly (inactive rows
included) because the shared entitlement snapshot holds active rows only; reading the snapshot made
a deactivated action vanish with no way to switch it back on. A single account's learn-token wallet
(balance, ledger, signed correction with a required reason) is under Revenue → a customer → _Learn
tokens_; the wallet and token-price admin routes require the platform owner. A correction and its
audit row commit in one transaction, and only for a newly applied movement: an unwritable audit
rolls the correction back (the request fails and can be retried with the same `Idempotency-Key`),
and a replayed key records nothing a second time.

Every billing switch an operator can flip is listed in
[the console shell README](../../README.md#switching-things-on-and-off).
