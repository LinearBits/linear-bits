package billing

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"
)

func TestIsDefinitiveStripeRejection(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name string
		err  error
		want bool
	}{
		{"400 invalid request", &stripe.Error{HTTPStatusCode: http.StatusBadRequest}, true},
		{"402 card error", &stripe.Error{HTTPStatusCode: http.StatusPaymentRequired}, true},
		{"422 unprocessable", &stripe.Error{HTTPStatusCode: http.StatusUnprocessableEntity}, true},
		{"409 conflict kept", &stripe.Error{HTTPStatusCode: http.StatusConflict}, false},
		{"500 server error kept", &stripe.Error{HTTPStatusCode: http.StatusInternalServerError}, false},
		{"503 unavailable kept", &stripe.Error{HTTPStatusCode: http.StatusServiceUnavailable}, false},
		{"deadline exceeded kept", context.DeadlineExceeded, false},
		{"nil error", nil, false},
	}
	for _, tc := range cases {
		if got := isDefinitiveStripeRejection(tc.err); got != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestCompanyAccessUntil(t *testing.T) {
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	end := now.AddDate(0, 0, 10)
	failed := now.AddDate(0, 0, -3)
	at := func(t time.Time) *time.Time { return &t }
	for _, tc := range []struct {
		name    string
		company CompanyAccount
		want    *time.Time
	}{
		{"renewing", CompanyAccount{BillingMode: companyBilledByStripe, Status: "active", CurrentPeriodEnd: &end},
			at(end.Add(companyRenewalGrace))},
		{"set to cancel", CompanyAccount{BillingMode: companyBilledByStripe, Status: "active", CurrentPeriodEnd: &end, CancelAtPeriodEnd: true},
			&end},
		{"by invoice", CompanyAccount{BillingMode: companyBilledByInvoice, Status: "active", CurrentPeriodEnd: &end}, &end},
		{"payment failed", CompanyAccount{BillingMode: companyBilledByStripe, Status: "past_due", CurrentPeriodEnd: at(now.AddDate(0, 1, 0)), PastDueSince: &failed},
			at(failed.Add(companyDunningGrace))},
		{"failed with no date", CompanyAccount{BillingMode: companyBilledByStripe, Status: "unpaid", CurrentPeriodEnd: &end}, nil},
		{"refunded period", CompanyAccount{BillingMode: companyBilledByStripe, Status: "active", CurrentPeriodEnd: &end, AccessRevokedThrough: &end}, nil},
		{"canceled", CompanyAccount{BillingMode: companyBilledByStripe, Status: "canceled", CurrentPeriodEnd: &end}, nil},
		{"never paid", CompanyAccount{BillingMode: companyBilledByStripe, Status: "none"}, nil},
	} {
		got := companyAccessUntil(tc.company)
		if (got == nil) != (tc.want == nil) || (got != nil && !got.Equal(*tc.want)) {
			t.Errorf("%s: access until %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestCompanyLifecycle(t *testing.T) {
	now := time.Now()
	later, earlier := now.Add(time.Hour), now.Add(-time.Hour)
	draft := CompanyAccount{BillingMode: companyBilledByStripe, Status: "incomplete", StripeSubscriptionID: "sub_1"}
	if !draft.Draft() || draft.Ended(now) {
		t.Fatal("a declined first payment is a draft")
	}
	refunded := CompanyAccount{BillingMode: companyBilledByStripe, Status: "active", StripeSubscriptionID: "sub_1", AccessUntil: &earlier}
	if refunded.Live(now) || refunded.Ended(now) {
		t.Fatal("a refunded period still renews, so it has not ended")
	}
	canceled := CompanyAccount{BillingMode: companyBilledByStripe, Status: "canceled", StripeSubscriptionID: "sub_1", AccessUntil: &earlier}
	if !canceled.Ended(now) {
		t.Fatal("a canceled plan with no access left has ended")
	}
	invoiced := CompanyAccount{BillingMode: companyBilledByInvoice, Status: "active", AccessUntil: &later}
	if invoiced.Draft() || invoiced.Ended(now) || !invoiced.Live(now) {
		t.Fatal("an invoiced company runs until its last day")
	}
}

func TestCleanCompanyName(t *testing.T) {
	for _, name := range []string{"Acme", "Booking.com", "Maersk A/S", "AC/DC Tribute Ltd", "  Initech   Inc. "} {
		if _, err := cleanCompanyName(name); err != nil {
			t.Errorf("%q refused", name)
		}
	}
	for _, name := range []string{"", "evil.com/verify", "Pay at acme.co/login", "https://x.y", "www.evil.com", "<b>Acme</b>", "Acme\u0007"} {
		if _, err := cleanCompanyName(name); err == nil {
			t.Errorf("%q accepted", name)
		}
	}
}

func TestCompanyEmailDomain(t *testing.T) {
	for _, tc := range []struct {
		email    string
		verified bool
		want     string
	}{
		{"pat@Acme.com", true, "acme.com"},
		{"pat@acme.com", false, ""},
		{"pat@gmail.com", true, ""},
		{"pat@comcast.net", true, ""},
		{"pat@", true, ""},
		{"@acme.com", true, ""},
	} {
		if got := companyEmailDomain(tc.email, tc.verified); got != tc.want {
			t.Errorf("companyEmailDomain(%q, %t) = %q, want %q", tc.email, tc.verified, got, tc.want)
		}
	}
}
