# Accounts (`/admin/users`)

The Accounts grant, the admin tiers and the Accounts/Revenue boundary are in
[docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md#what-each-role-actually-sees).

- **Accounts.** Search matches email or display name, or one exact profile id; signup range, sort,
  page and `?open=<profileId>` live in the URL. Export CSV takes the current filter (5,000 rows);
  selected rows can be exported or their emails copied. Staff notes are append-only `note` audit
  rows shown in the account's activity (users manage). For anyone but the platform owner, that
  activity lists only account operations recorded on the profile: no billing or role/grant changes,
  and nothing the account itself did in the console. The Sessions section lists live sessions by
  hashed id (no IP or device is stored); revoking one follows force logout's gate and tier rule.
  "Send password reset" mails a one-hour link through the forgot-password mailer, refuses suspended,
  anonymized and password-less accounts, and allows one per minute (users manage, excluding legacy
  support).
- **Accounts → Learning.** A third workspace tab reads `GET /api/admin/users/{id}/learning` (Users
  view): progress tiles, reviews, enrollments, saved-item counts, reminder and drip preferences, the
  notification-preference table, recent lifecycle mail, terms acceptance, linked sign-in providers
  and referral. Effective plan and usage meters are shown only to the platform owner; scoped admins
  receive no plan or subscription fields. Any block the server cannot answer (missing table) shows
  an Unavailable chip; Refresh re-reads. No mail body, token or unsubscribe link is returned.
- **Accounts → Credential trust.** Export CSV of the filtered credentials (5,000 cap, audited).

## Suspension, sign-out and XP

Suspending, reactivating and signing out an account follow the admin tiers (owner > admin > support
and editor): an operator may act on their own tier and below, never above, so support cannot lock
the owner out. Accounts → _XP_ follows the same tiers, and sends an `Idempotency-Key` per account
and signed amount: a retried key returns the first result (`replayed: true`) without applying the
delta or writing an audit row again, and a key reused for a different amount gets 409. XP has no
ledger of its own, so the key's ref is kept on the adjustment's `xp_adjust` audit row. A suspension
of a paying account stops its Stripe subscription only after every refusal has been checked
(including "cannot suspend the last active full admin"), so a refused request never cancels billing.

The ML Lab's churn-risk and upgrade-propensity badges on Accounts rows are described in
[ML Lab](../ml/README.md); the ERP workspaces card in [ERP Platform Ops](../erp/README.md).
