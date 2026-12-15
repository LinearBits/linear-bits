# Billing release policy

How the `billing` release flag freezes spend. The flag contract is
[docs/FEATURE-FLAGS.md](../../../../../docs/FEATURE-FLAGS.md); the billing
engine is [docs/BILLING-ENGINE.md](../../../../../docs/BILLING-ENGINE.md). Paths
are relative to `backend/`.

## Worked example: the `billing` freeze buys a Stripe object

Worth knowing because it is the one kill switch whose "off" position creates
state in someone else's system. `billing` freezes **starting** spend, not ending
or repairing it: exactly three routes close (`POST /checkout`,
`POST /credits/checkout`, `POST /addons`), and `POST /portal` stays open because
a customer must always be able to change a card or cancel
(`internal/domains/commerce/billing/api.go:165`). But the Pro portal configuration this service
pins deliberately allows a price update across Pro's three cycles, and
weekly → annual bills a proration immediately — so while the flag is off a Pro
portal session runs against a **derived twin** of that configuration with
subscription updates disabled.

The twin is a real Stripe object, tagged `linearbits_frozen_from: <live id>`.
Three properties keep that from multiplying: the tag is read back before
creating, so a restart or a second replica mid-freeze reuses the twin the
account already holds (`findFrozenPortalConfiguration`,
`internal/domains/commerce/billing/regional_readiness.go:442`) rather than minting another; the
tag is a hint, never a promise, so a tagged candidate is skipped unless it
re-passes the same price-lock validation a fresh one must clear; and a freshly
created twin that fails validation is deactivated before the error returns, so a
persistent fault cannot leave one orphan per portal open. A **lookup** failure
deliberately falls through to create — a duplicate object is the smaller harm
than trapping a payer who wants to cancel — while a **validation** failure fails
the portal open with a `502` rather than silently falling back to the
price-changing live configuration. The in-process memo
(`frozenPortalCache`, `regional_readiness.go:375`) sits in front of all this as
a cache, not as the defence.

## The release test asserts the discriminator

**A vacuous guard passed with the kill switch deleted.** `internal/domains/commerce/billing`'s
release test asserted a bare 503 on a handler that already 503'd for an
unrelated reason (unconfigured Stripe), so deleting the flag check left the
suite green. A release guard must assert the *discriminator* — the status,
the `Retry-After`, and the refusal body together — and pair it with a control
case that is enabled.
