package billing

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stripe/stripe-go/v82"
)

func TestCheckoutTrustDecorationsFollowTheEnvSwitches(t *testing.T) {
	t.Setenv(envStripeAutomaticTax, "")
	t.Setenv(envStripeTermsConsent, "")
	params := &stripe.CheckoutSessionCreateParams{}
	decorateCheckoutTrust(params)
	if params.AutomaticTax != nil || params.ConsentCollection != nil {
		t.Fatal("nothing may be added before the owner flips the switches")
	}

	t.Setenv(envStripeAutomaticTax, "true")
	params = &stripe.CheckoutSessionCreateParams{}
	decorateCheckoutTrust(params)
	if params.AutomaticTax == nil || !*params.AutomaticTax.Enabled {
		t.Fatal("STRIPE_AUTOMATIC_TAX=true must enable automatic tax")
	}
	if params.ConsentCollection == nil || *params.ConsentCollection.TermsOfService != "required" {
		t.Fatal("consent collection follows the tax switch by default")
	}

	t.Setenv(envStripeTermsConsent, "false")
	params = &stripe.CheckoutSessionCreateParams{}
	decorateCheckoutTrust(params)
	if params.AutomaticTax == nil || params.ConsentCollection != nil {
		t.Fatal("STRIPE_TERMS_CONSENT=false keeps consent off while tax stays on")
	}

	t.Setenv(envStripeAutomaticTax, "")
	t.Setenv(envStripeTermsConsent, "true")
	params = &stripe.CheckoutSessionCreateParams{}
	decorateCheckoutTrust(params)
	if params.AutomaticTax != nil || params.ConsentCollection == nil {
		t.Fatal("STRIPE_TERMS_CONSENT=true collects consent without tax")
	}
	decorateCheckoutTrust(nil)
}

type recordingTerms struct{ calls []string }

func (r *recordingTerms) RecordTermsAcceptance(_ context.Context, profileID, surface string) error {
	r.calls = append(r.calls, profileID+"|"+surface)
	return nil
}

func TestCheckoutWebhookStampsTermsOnlyWhenConsentWasAccepted(t *testing.T) {
	h := newTestHandler()
	terms := &recordingTerms{}
	WithTermsRecorder(terms)(h)
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)

	accepted := creditPackSession(stripe.CheckoutSessionPaymentStatusPaid)
	accepted.Consent = &stripe.CheckoutSessionConsent{TermsOfService: stripe.CheckoutSessionConsentTermsOfServiceAccepted}
	_ = h.applyCheckoutSession(r, accepted)
	if len(terms.calls) != 1 || terms.calls[0] != "profile-abc|checkout" {
		t.Fatalf("stamped %v", terms.calls)
	}

	silent := creditPackSession(stripe.CheckoutSessionPaymentStatusPaid)
	_ = h.applyCheckoutSession(r, silent)
	if len(terms.calls) != 1 {
		t.Fatalf("a session without consent stamped terms: %v", terms.calls)
	}
}

func TestAutomaticTaxLetsCheckoutSaveTheAddressOnAnExistingCustomer(t *testing.T) {
	t.Setenv(envStripeAutomaticTax, "true")
	t.Setenv(envStripeTermsConsent, "")
	// Offer and add-on Checkout pass a Customer created without an address;
	// Stripe Tax refuses such a session unless customer_update.address=auto.
	params := &stripe.CheckoutSessionCreateParams{Customer: stripe.String("cus_1")}
	decorateCheckoutTrust(params)
	if params.CustomerUpdate == nil || params.CustomerUpdate.Address == nil || *params.CustomerUpdate.Address != "auto" {
		t.Fatalf("customer_update.address must be auto with automatic tax, got %+v", params.CustomerUpdate)
	}

	// The plan Checkout's own CustomerUpdate is kept as is.
	planUpdate := &stripe.CheckoutSessionCreateCustomerUpdateParams{Address: stripe.String("auto"), Name: stripe.String("auto")}
	params = &stripe.CheckoutSessionCreateParams{Customer: stripe.String("cus_1"), CustomerUpdate: planUpdate}
	decorateCheckoutTrust(params)
	if params.CustomerUpdate != planUpdate {
		t.Fatal("an existing CustomerUpdate must not be replaced")
	}

	// Without a Customer there is nothing to update.
	params = &stripe.CheckoutSessionCreateParams{}
	decorateCheckoutTrust(params)
	if params.CustomerUpdate != nil {
		t.Fatal("no CustomerUpdate without a Customer")
	}

	t.Setenv(envStripeAutomaticTax, "")
	params = &stripe.CheckoutSessionCreateParams{Customer: stripe.String("cus_1")}
	decorateCheckoutTrust(params)
	if params.CustomerUpdate != nil {
		t.Fatal("tax off must leave CustomerUpdate alone")
	}
}

func TestAppendCheckoutSessionIDKeepsTheFragmentLast(t *testing.T) {
	cases := map[string]string{
		"https://a.test/p":                         "https://a.test/p?session_id={CHECKOUT_SESSION_ID}",
		"https://a.test/p?x=1":                     "https://a.test/p?x=1&session_id={CHECKOUT_SESSION_ID}",
		"https://a.test/p#billing":                 "https://a.test/p?session_id={CHECKOUT_SESSION_ID}#billing",
		"https://a.test/p?x=1#f?y=2":               "https://a.test/p?x=1&session_id={CHECKOUT_SESSION_ID}#f?y=2",
		"https://a.test/p?s={CHECKOUT_SESSION_ID}": "https://a.test/p?s={CHECKOUT_SESSION_ID}",
	}
	for in, want := range cases {
		if got := appendCheckoutSessionID(in); got != want {
			t.Errorf("appendCheckoutSessionID(%q) = %q, want %q", in, got, want)
		}
	}
}
