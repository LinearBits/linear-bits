package billing

import (
	"context"
	"log/slog"
	"os"
	"strings"

	"github.com/stripe/stripe-go/v82"
)

// Checkout trust decorations: tax and terms consent.
//
// Both depend on dashboard state the code cannot create — Stripe Tax needs an
// origin address and registrations, consent collection needs public Terms and
// Privacy URLs on the account — and a session created without them fails
// outright. They therefore ride env switches the operator flips AFTER completing
// the required Stripe dashboard configuration:
//
//	STRIPE_AUTOMATIC_TAX=true   adds AutomaticTax{Enabled} and, unless
//	                            STRIPE_TERMS_CONSENT says otherwise, consent
//	                            collection too.
//	STRIPE_TERMS_CONSENT=true   collects ToS consent on its own; =false keeps
//	                            it off while tax is on.
//
// The webhook stamps the acceptance from sess.Consent.TermsOfService.
const (
	envStripeAutomaticTax = "STRIPE_AUTOMATIC_TAX"
	envStripeTermsConsent = "STRIPE_TERMS_CONSENT"
)

func stripeAutomaticTaxEnabled() bool {
	return strings.EqualFold(strings.TrimSpace(os.Getenv(envStripeAutomaticTax)), "true")
}

func stripeTermsConsentEnabled() bool {
	switch strings.ToLower(strings.TrimSpace(os.Getenv(envStripeTermsConsent))) {
	case "true":
		return true
	case "false":
		return false
	}
	return stripeAutomaticTaxEnabled()
}

func decorateCheckoutTrust(params *stripe.CheckoutSessionParams) {
	if params == nil {
		return
	}
	if stripeAutomaticTaxEnabled() {
		params.AutomaticTax = &stripe.CheckoutSessionAutomaticTaxParams{Enabled: stripe.Bool(true)}
		// Stripe Tax needs an address on an existing Customer; ensureCustomer
		// creates them with none, so let Checkout save the one it collects.
		if params.Customer != nil && params.CustomerUpdate == nil {
			params.CustomerUpdate = &stripe.CheckoutSessionCustomerUpdateParams{Address: stripe.String("auto")}
		}
	}
	if stripeTermsConsentEnabled() {
		params.ConsentCollection = &stripe.CheckoutSessionConsentCollectionParams{
			TermsOfService: stripe.String("required"),
		}
	}
}

// TermsRecorder is the profile store slice the webhook stamps through.
type TermsRecorder interface {
	RecordTermsAcceptance(ctx context.Context, profileID, surface string) error
}

// SetTermsRecorder wires terms stamping from checkout consent. Nil disables.
func (h *Handler) SetTermsRecorder(t TermsRecorder) { h.terms = t }

// stampCheckoutConsent records a terms acceptance when the session collected
// one. Best-effort: the purchase is already made, and a stamping failure must
// not make Stripe retry the fulfilment.
func (h *Handler) stampCheckoutConsent(ctx context.Context, profileID string, sess *stripe.CheckoutSession) {
	if h == nil || h.terms == nil || sess == nil || sess.Consent == nil {
		return
	}
	if sess.Consent.TermsOfService != stripe.CheckoutSessionConsentTermsOfServiceAccepted {
		return
	}
	if err := h.terms.RecordTermsAcceptance(ctx, profileID, "checkout"); err != nil {
		slog.Warn("billing: checkout consent not recorded", "profile", profileID, "session", sess.ID, "error", err)
	}
}
