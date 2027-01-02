# Free Access (`/admin/comps`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

Free Access is owner-only. It grants Pro directly to an existing account whose address is verified,
or emails a claim link to the address otherwise (no account, or one that never proved the address);
claiming needs a verified address too. Gifts stack on the account's current period. Withdrawing an
invitation disables that link; revoking an active gift ends only that gift: its remaining time comes
off the account, gifts stacked after it move earlier by the same amount, and the account drops to
Free only when no gift remains. The Free Access ledger is paged newest first. The console sends an
`Idempotency-Key` with each gift. Confirming again after a lost response returns the first result
(`replayed`) without a second period, ledger row, or email; a new gift is a new key and still
stacks. For an unclaimed invitation, a new gift replaces the previous link only after the mail
provider accepts the new message. If delivery fails, the original link remains valid.

- **Free Access.** Rows carry `source` (admin / referral) with a Referrer link into Accounts when
  the viewer holds Users view, a client-side Source filter, and Revoke selected (one audited revoke
  per row, failures do not stop the loop, summary toast).
- **Free Access.** Email search, status filter, CSV export, and Resend for a pending invitation:
  only the token hash is stored, so it mails a new link and withdraws the old one (owner only,
  idempotent per `Idempotency-Key`, audited).
