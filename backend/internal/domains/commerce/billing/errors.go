package billing

import (
	"errors"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

var (
	// ErrInvalidPlan is returned when checkout is requested for free/unknown.
	ErrInvalidPlan = httputil.NewClientError("choose starter or pro")
	// ErrNoBillingAccount is returned when portal is opened before checkout.
	ErrNoBillingAccount = httputil.NewClientError("no billing account yet — subscribe first")
	// ErrNoActiveSubscription means the user has no Stripe subscription to attach addons to.
	ErrNoActiveSubscription = httputil.NewClientError("no active subscription")
	// ErrInvalidReturnURL is returned when a redirect URL is not allowlisted.
	ErrInvalidReturnURL = httputil.NewClientError("return url not allowed")
	// ErrBillingNotConfigured is returned when Stripe checkout env is incomplete.
	ErrBillingNotConfigured = httputil.NewClientError("billing is not configured")
	// ErrInvalidCreditPack is returned when a credit-pack checkout is requested for an unknown or unconfigured pack.
	ErrInvalidCreditPack = httputil.NewClientError("choose a valid credit pack")
	// ErrCycleNotConfigured rejects a checkout for a cycle the plan does not sell
	// (no resolvable Stripe price) — never silently bill a different cycle.
	ErrCycleNotConfigured = httputil.NewClientError("this billing cycle is not available for this plan")
	// ErrInvalidInterval rejects an interval outside week/month/year.
	ErrInvalidInterval = httputil.NewClientError("interval must be week, month, or year")
	// ErrInvalidCheckoutUIMode rejects an unknown checkout ui_mode value.
	ErrInvalidCheckoutUIMode = httputil.NewClientError("ui_mode must be hosted or embedded")
	// ErrAlreadySubscribed rejects a new plan Checkout while an active plan
	// subscription already exists — plan changes go through the billing portal.
	ErrAlreadySubscribed = httputil.NewClientError("already subscribed — manage the plan in the billing portal")
	// ErrStaffAccessIncluded rejects customer plan/offer Checkout for platform
	// staff accounts that already hold full staff entitlements.
	ErrStaffAccessIncluded  = httputil.NewClientError("staff accounts already include full access — no plan is needed")
	ErrCheckoutPriceChanged = httputil.NewClientError("pricing_changed")
	// ErrStripeCustomerConflict prevents a profile from being rebound to a
	// different Stripe customer. Treating a conditional UPDATE that touched zero
	// rows as success can put the subscription on one customer while the portal
	// and invoice webhooks keep using another.
	ErrStripeCustomerConflict = errors.New("profile is already linked to a different stripe customer")
	// ErrBillingProfileNotFound means a write targeted a profile row that does
	// not exist (for example Stripe metadata naming an erased account), so the
	// snapshot was not stored anywhere.
	ErrBillingProfileNotFound = errors.New("billing profile not found")
	// ErrCreditsMovedToJobs means pad no longer sells or grants job apply credits
	// after the Jobs cutover (credits live on linear-pad-jobs).
	ErrCreditsMovedToJobs = httputil.NewClientError("apply credits are managed by the Jobs service")
	// ErrAddonBillingUnresolved refuses to remove an add-on whose Stripe item
	// cannot be found, so access never ends while Stripe keeps charging.
	ErrAddonBillingUnresolved = httputil.NewClientError("add-on billing could not be located — manage it in the billing portal or contact support")
)
