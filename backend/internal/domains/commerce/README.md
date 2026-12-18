# Commerce domain

Billing, subscriptions, offers, grants, and metered usage enforcement shared across Learn, Career,
and platform workspaces. Domain boundaries are documented in
[the architecture](../../../../docs/ARCHITECTURE.md).

## Package layout

- `billing/` — Stripe checkout, customer portal, subscription webhooks, invoicing, and billing
  lifecycle handlers.
- `entitlement/` — Plans, offers, promotional grants, feature entitlements, and usage meters.
  Read-side keys and types shared with other domains live in `internal/platform/entitlementkit`.
