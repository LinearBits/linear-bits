// Package billing manages Stripe subscriptions and plan entitlements.
//
// Routes:
//
//	GET  /api/billing/catalog   — authoritative public catalog + enabled flag
//	POST /api/billing/checkout  — signed-in; starts Stripe Checkout (starter|pro);
//	                              ui_mode=embedded returns client_secret for Learn
//	POST /api/billing/portal    — signed-in; opens Stripe Customer Portal
//	POST /api/billing/webhook   — Stripe-signed; no session or CORS; separate 120/minute IP rate limit
//
// Env (also loaded into config.Config):
//
//	STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, APP_URL
//
// Checkout resolves an exact active billing.plan_prices row.
//
// Plan matrix is DB-driven — Free / Starter ($2) / Pro ($7/week, $17/month,
// $79/year). Repricing moves displaced price IDs into a reverse-lookup-only
// alias table.
// Feature gates use entitlement.Require (flags, grants and add-ons) and
// entitlement.SpendAllowance (meters); admins bypass checks.
package billing
