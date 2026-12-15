# Growth: promo codes and referrals (`/admin/growth`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

`/admin/growth` is owner-only, reads and writes alike (`ownerOnly`, and every route under
`/api/admin/growth/*` uses the owner gate). Tabs: Overview, Promo codes, Referrals, Referrers and
Program settings; the tab and the open record live in the URL (`?tab=`, `?open=`). A panel whose
route answers 404, 405 or 501 says the server does not have it yet.

- **Promo codes** give a free first period on a plan Checkout, with the card collected up front — a
  Stripe trial, not a coupon. The billing side is in
  [BILLING-ENGINE.md](../../../../../../../docs/BILLING-ENGINE.md#promo-codes). The console creates
  codes from presets (free
  month, two weeks, custom: trial days, plans, cycles, new customers only, redemption cap,
  per-customer limit, start/end, campaign), edits everything but the code, and archives or restores.
  A row's sidebar loads its redemptions and copies the share link `/pricing?promo=CODE`. Status is
  derived (`live`, `scheduled`, `expired`, `exhausted`, `inactive`, `archived`). The overview's
  trial and conversion cards follow the 7/30/90-day switch through
  `GET /api/admin/growth/promo-codes/overview?days=` (redemptions whose Checkout opened in the
  window, plus a zero-filled daily series); a server without that route falls back to all-time sums.
  Create honours `Idempotency-Key` (`billing.promo_codes.operation_ref`): a retry answers 200 with
  the first code instead of a second one. Audit actions
  `growth.promo_create|update|archive|restore`.
- **Referrals** ("give a week, get a week") are configurable through
  `public.referral_program`: on/off, the referee's and referrer's reward (week, two
  weeks, month, year), the reward cap and its rolling window, up to six milestone bonuses, and the
  share message. Saving needs a reason. Pausing makes claims answer 409 while rewards already owed
  are still paid. A milestone counts activated, unrevoked friends, is paid once (the award row's
  key) and, when added after a member already passed it, lands with their next reward.
- **Activated** means the referrer was paid for the claim and it was not revoked; **converted**
  means the claimant later had an `active` subscription event on a non-free plan, or is a live
  `active` profile with a Stripe subscription — comps and trials never count. The overview's daily
  series is zero-filled per UTC day; `totals.codes` is all time, the other totals follow the window.
- **Link visits** come from `POST /api/referrals/visit` (public, 30 per minute per address): one row
  per code, visitor and UTC day, the landing path without its query, and an HMAC visitor hash —
  never an IP.
- **Fraud controls.** Claims carry hint flags: `same_domain` (claimant and referrer share a
  non-webmail domain) and `burst` (the referrer had five or more claims within 24 hours of this
  one); flags never refuse anything on their own. Referrers can have their code disabled with a
  reason (claims then answer like an unknown code, existing claims stand, `/me` reports
  `code_disabled`) and enabled again. While the code is disabled, or the referrer's account is
  suspended, the referrer's rewards for pending claims are held, and paid once the code is enabled
  or the account reinstated. Revoking a claim uses Free Access's
  `POST /api/admin/comps/{id}/revoke`, which ends only that gift: its remaining time comes off the
  account and other gifts keep running. Audit actions `growth.referral_settings_update`,
  `growth.referral_code_disable|enable`; export surfaces `growth_promo_codes`,
  `growth_promo_redemptions`, `growth_referrals`.
- **Learner side.** Profile → Account has the Invite friends card (share link with Copy, native
  Share, X, LinkedIn, WhatsApp and email; visits, joined, pending, earned and remaining; the
  milestone track; invite history), reachable from the account menu's Invite friends row and
  `/profile#invite-friends`. A `?ref=` landing reports one visit per code per browser session. The
  milestone track trusts the server's `reached` (activated friends whose claims stand). The reward
  worker prunes `referral_visits` older than 400 days, 5,000 rows per tick.

Growth's Overview also shows the ML Lab's At-risk Pro and Ready to upgrade shortlists (see
[ML Lab](../ml/README.md)).
