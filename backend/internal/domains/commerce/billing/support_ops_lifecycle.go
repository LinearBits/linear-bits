package billing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/stripe/stripe-go/v82"
)

func (h *Handler) recordSupportAudit(r *http.Request, actor *identitykit.Profile, e SupportAuditEntry) {
	if h.support == nil {
		return
	}
	if actor != nil {
		e.ActorProfileID, e.ActorEmail, e.ActorRole = actor.ID, actor.Email, actor.ResolvedAdminRole()
	}
	e.IP = clientip.From(r)
	if ua := r.UserAgent(); ua != "" {
		e.UserAgent = truncateUTF8(ua, 512)
	}
	e.RequestID = strings.TrimSpace(r.Header.Get("X-Request-ID"))
	e.RequestID = truncateUTF8(e.RequestID, 128)
	writeCtx, cancelWrite := detachedWriteContext(r.Context())
	defer cancelWrite()
	if err := h.support.RecordSupportAudit(writeCtx, e); err != nil {
		slog.Warn("billing: support audit write failed", "action", e.Action, "error", err)
	}
}

func decodeJSONBody(r *http.Request, dst any) error {
	if r.Body == nil {
		return nil
	}
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<16))
	if err := dec.Decode(dst); err != nil && !errors.Is(err, io.EOF) {
		return err
	}
	return nil
}

// truncateUTF8 caps s at maxBytes without splitting a multi-byte rune, which
// Postgres text columns and Stripe would reject as invalid UTF-8.
func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	return strings.ToValidUTF8(s[:maxBytes], "")
}

func mustJSON(v any) json.RawMessage {
	b, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	return b
}

// currencyExponent is the number of minor-unit digits Stripe uses for a
// currency. Anything not listed is two-decimal.
var currencyExponent = map[string]int{
	"BIF": 0, "CLP": 0, "DJF": 0, "GNF": 0, "JPY": 0, "KMF": 0, "KRW": 0, "MGA": 0,
	"PYG": 0, "RWF": 0, "UGX": 0, "VND": 0, "VUV": 0, "XAF": 0, "XOF": 0, "XPF": 0,
	"BHD": 3, "JOD": 3, "KWD": 3, "OMR": 3, "TND": 3,
}

// formatMoney renders a Stripe minor-unit amount for display and audit text,
// using integer math so large amounts never pick up float rounding.
func formatMoney(minor int64, currency string) string {
	code := strings.ToUpper(strings.TrimSpace(currency))
	exp, ok := currencyExponent[code]
	if !ok {
		exp = 2
	}
	sign := ""
	abs := uint64(minor)
	if minor < 0 {
		sign = "-"
		abs = uint64(-(minor + 1)) + 1
	}
	if exp == 0 {
		return fmt.Sprintf("%s%d %s", sign, abs, code)
	}
	scale := uint64(1)
	for i := 0; i < exp; i++ {
		scale *= 10
	}
	return fmt.Sprintf("%s%d.%0*d %s", sign, abs/scale, exp, abs%scale, code)
}

func orDash(s string) string {
	if strings.TrimSpace(s) == "" {
		return "no reason given"
	}
	return s
}

// CancelForAccountClosure ends a subscription because the person is closing
// their account. Implements profile.BillingCanceller.
//
// Cancels immediately rather than at period end: the account is being erased,
// so there is nobody left to keep serving for the remainder of the period, and
// leaving a subscription running against a scrubbed profile is how an erased
// customer keeps receiving charges they cannot log in to dispute.
//
// Returns (false, nil) when there is nothing to cancel. That is the common
// case — most closures are free accounts — and it must not be an error, or no
// free user could ever close their account.
//
// A company they own outlives them: see CompanyPlans.releaseForClosure.
func (h *Handler) CancelForAccountClosure(ctx context.Context, profileID string) (bool, error) {
	if h != nil && h.company != nil {
		if err := h.company.releaseForClosure(ctx, profileID); err != nil {
			return false, err
		}
	}
	return h.cancelForAccessWithdrawal(ctx, profileID)
}

// CancelForAccountSuspension ends a subscription because an operator has
// suspended the account.
//
// Suspension withdraws the service completely — every sign-in path refuses a
// suspended profile — so the subscription behind it has to stop too. It did
// not: suspending a paying subscriber left Stripe renewing every month against
// somebody who could not log in, and therefore could not reach the billing
// portal to cancel. Their only remaining move was a chargeback, which costs the
// dispute fee and counts against the account's dispute rate.
//
// Cancels rather than pausing collection. A paused subscription is a promise to
// resume billing, and reactivation is a decision an operator makes later with
// its own conversation; re-subscribing is a click, whereas silently resuming
// charges on an account that was suspended for cause is not something the
// customer agreed to.
//
// A company they were the last to run stops renewing too, for the same reason:
// see CompanyPlans.releaseForSuspension.
func (h *Handler) CancelForAccountSuspension(ctx context.Context, profileID string) (bool, error) {
	if h != nil && h.company != nil {
		if err := h.company.releaseForSuspension(ctx, profileID); err != nil {
			return false, err
		}
	}
	return h.cancelForAccessWithdrawal(ctx, profileID)
}

// addonSubscriptionLister reports the Stripe subscriptions still billing a
// profile for recurring add-ons. Optional on Store the way periodAccessRevoker
// is: the production Repository implements it, focused test stores need not.
type addonSubscriptionLister interface {
	ListBillableAddonSubscriptionIDs(ctx context.Context, profileID string) ([]string, error)
}

// cancelForAccessWithdrawal stops billing for an account that is losing access.
// Shared by closure and suspension so the two cannot drift: whichever way access
// goes away, the charge goes away with it.
//
// "Billing" is every Stripe subscription the profile pays for, not only the one
// on the plan row. A recurring add-on bought through Checkout is its own
// subscription and is deliberately never written to profiles, so cancelling
// just the plan left an add-on-only customer — and the add-on half of everyone
// else — renewing against an account nobody could sign in to.
func (h *Handler) cancelForAccessWithdrawal(ctx context.Context, profileID string) (bool, error) {
	if h == nil || h.repo == nil {
		return false, nil
	}
	state, err := h.repo.GetByProfileID(ctx, profileID)
	if err != nil {
		return false, err
	}
	if state == nil {
		return false, nil
	}
	planSubID := strings.TrimSpace(state.StripeSubscriptionID)
	var addonSubIDs []string
	if lister, ok := h.repo.(addonSubscriptionLister); ok {
		listed, err := lister.ListBillableAddonSubscriptionIDs(ctx, profileID)
		if err != nil {
			// Not knowing is not the same as there being none: closure aborts
			// rather than erase an account an add-on may still be charging.
			return false, fmt.Errorf("list add-on subscriptions for account closure: %w", err)
		}
		seen := map[string]bool{planSubID: true}
		for _, id := range listed {
			id = strings.TrimSpace(id)
			if id == "" || seen[id] {
				continue
			}
			seen[id] = true
			addonSubIDs = append(addonSubIDs, id)
		}
	}
	if planSubID == "" && len(addonSubIDs) == 0 {
		// No recorded Stripe subscription. Clear the
		// local plan anyway so an erased profile does not keep comped or stale
		// paid entitlements attached to it.
		if err := h.repo.ClearSubscription(ctx, profileID); err != nil {
			return false, err
		}
		h.invalidateProfileAccess(profileID)
		return false, nil
	}

	if h.secret == "" {
		return false, ErrBillingNotConfigured
	}

	// Add-on subscriptions first, each closed locally as soon as Stripe confirms.
	// If a later cancel fails the whole operation fails, and the retry must not
	// re-cancel what is already gone — Stripe answers that with an error too.
	for _, subID := range addonSubIDs {
		if err := h.stripe.cancelStripeSubscription(ctx, subID, state.StripeCustomerID); err != nil {
			return false, fmt.Errorf("cancel add-on subscription %s for account closure: %w", subID, err)
		}
		if h.engine != nil {
			if err := h.engine.CancelSubscriptionItemsForStripeSubExcept(ctx, profileID, subID, nil); err != nil {
				slog.Warn("billing: local add-on clear after closure cancel failed; webhook will reconcile",
					"profile", profileID, "subscription", subID, "error", err)
			}
		}
	}
	if planSubID != "" {
		if err := h.stripe.cancelStripeSubscription(ctx, planSubID, state.StripeCustomerID); err != nil {
			// Surfaced to the caller on purpose: profile closure aborts rather than
			// erase an account that Stripe would keep billing.
			return false, fmt.Errorf("cancel subscription %s for account closure: %w", planSubID, err)
		}
	}
	if err := h.repo.ClearSubscription(ctx, profileID); err != nil {
		// Stripe already cancelled, so the money has stopped. Report success and
		// let the customer.subscription.deleted webhook reconcile local state.
		slog.Warn("billing: local clear after closure cancel failed; webhook will reconcile",
			"profile", profileID, "subscription", planSubID, "error", err)
	} else {
		h.invalidateProfileAccess(profileID)
	}
	return true, nil
}

// cancelStripeSubscription cancels subID immediately. A subscription Stripe no
// longer has, or one that has already ended, counts as cancelled: Stripe
// answers a second cancel with an error, so a retried account closure (or one
// whose deletion webhook was lost) would otherwise fail forever and leave the
// account impossible to close.
func (s *stripeAPI) cancelStripeSubscription(ctx context.Context, subID, customerID string) error {
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	cancelParams := &stripe.SubscriptionCancelParams{}
	cancelParams.Context = sctx
	_, err := s.subscriptions.Cancel(subID, cancelParams)
	if err == nil {
		return nil
	}
	if stripeNotFound(err) {
		if strings.TrimSpace(customerID) == "" {
			return fmt.Errorf("cannot verify missing subscription %s without its customer: %w", subID, err)
		}
		checkCtx, stop := boundStripeContext(ctx)
		defer stop()
		params := &stripe.CustomerParams{}
		params.Context = checkCtx
		customer, checkErr := s.customers.Get(customerID, params)
		if checkErr != nil {
			return fmt.Errorf("verify customer for missing subscription: %w", checkErr)
		}
		if customer == nil || customer.ID != customerID {
			return errors.New("could not verify the customer for a missing subscription")
		}
		return nil
	}
	current, getErr := s.fetchSubscriptionForBilling(ctx, subID)
	if getErr == nil && current != nil && subscriptionEnded(current.Status) {
		return nil
	}
	return err
}

// subscriptionEnded reports whether Stripe will never bill this subscription
// again.
func subscriptionEnded(status stripe.SubscriptionStatus) bool {
	return status == stripe.SubscriptionStatusCanceled || status == stripe.SubscriptionStatusIncompleteExpired
}

// stripeNotFound reports whether err is Stripe saying the object does not exist.
func stripeNotFound(err error) bool {
	var stripeErr *stripe.Error
	return errors.As(err, &stripeErr) && stripeErr.HTTPStatusCode == http.StatusNotFound
}
