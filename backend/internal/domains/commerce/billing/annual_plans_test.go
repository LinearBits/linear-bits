package billing

// Catalog cycle synthesis covers every cycle a plan can sell
// (week/month/year) exclusively through billing.plan_prices.

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func weekPrice(cents int, stripeID string) entitlement.PlanPrice {
	return entitlement.PlanPrice{Interval: IntervalWeek, PriceCents: cents, StripePriceID: stripeID, Active: true, Visible: true}
}

func monthPrice(cents, trial int, stripeID string) entitlement.PlanPrice {
	return entitlement.PlanPrice{Interval: IntervalMonth, PriceCents: cents, TrialDays: trial, StripePriceID: stripeID, Active: true, Visible: true}
}

func yearPrice(cents int, stripeID string) entitlement.PlanPrice {
	return entitlement.PlanPrice{Interval: IntervalYear, PriceCents: cents, StripePriceID: stripeID, Active: true, Visible: true}
}

func TestAppendPriceRows(t *testing.T) {
	cases := []struct {
		name    string
		handler *Handler
		plans   []entitlement.Plan
		wantIDs []string
		wantAt  map[int]struct {
			interval string
			cents    int
		}
	}{
		{
			name:    "paid plan without normalized prices is suppressed",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "free", Interval: "month", Visible: true, Active: true},
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true},
			},
			wantIDs: []string{"free"},
		},
		{
			name:    "three cycles: month first, then week, then year",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "free", Interval: "month", Visible: true, Active: true},
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					weekPrice(900, "price_wk"), monthPrice(1900, 7, "price_mo"), yearPrice(7900, "price_yr"),
				}},
			},
			wantIDs: []string{"free", "pro", "pro", "pro"},
			wantAt: map[int]struct {
				interval string
				cents    int
			}{
				1: {IntervalMonth, 1900}, // plan_prices overlays the stale billing.plans price
				2: {IntervalWeek, 900},
				3: {IntervalYear, 7900},
			},
		},
		{
			name:    "a cycle with no Stripe price id is not advertised",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					weekPrice(900, ""), monthPrice(1900, 7, "price_mo"),
				}},
			},
			wantIDs: []string{"pro"},
			wantAt: map[int]struct {
				interval string
				cents    int
			}{0: {IntervalMonth, 1900}},
		},
		{
			name:    "an active monthly row without a Stripe price id is not advertised",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					monthPrice(1700, 7, ""),
				}},
			},
			wantIDs: []string{},
		},
		{
			name:    "an inactive cycle row is not advertised",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					{Interval: IntervalWeek, PriceCents: 900, StripePriceID: "price_wk", Active: false},
					monthPrice(1900, 7, "price_mo"),
				}},
			},
			wantIDs: []string{"pro"},
			wantAt: map[int]struct {
				interval string
				cents    int
			}{0: {IntervalMonth, 1900}},
		},
		{
			name:    "a hidden cycle row is not advertised",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					{Interval: IntervalWeek, PriceCents: 700, StripePriceID: "price_wk", Active: true, Visible: false},
					monthPrice(1700, 7, "price_mo"),
				}},
			},
			wantIDs: []string{"pro"},
			wantAt: map[int]struct {
				interval string
				cents    int
			}{0: {IntervalMonth, 1700}},
		},
		{
			name:    "paid plans expose only their exact normalized cycles",
			handler: &Handler{},
			plans: []entitlement.Plan{
				{ID: "starter", PriceCents: 200, Interval: "month", Visible: true, Active: true},
				{ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true, Prices: []entitlement.PlanPrice{
					weekPrice(900, "price_wk"),
				}},
			},
			wantIDs: []string{"pro"},
			wantAt: map[int]struct {
				interval string
				cents    int
			}{0: {IntervalWeek, 900}},
		},
		{
			name:    "empty catalog",
			handler: &Handler{},
			plans:   nil,
			wantIDs: []string{},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := tc.handler.appendPriceRows(tc.plans)
			if len(got) != len(tc.wantIDs) {
				t.Fatalf("len=%d want %d (%+v)", len(got), len(tc.wantIDs), got)
			}
			monthDone := false
			for i, p := range got {
				if p.ID != tc.wantIDs[i] {
					t.Fatalf("plans[%d].ID=%q want %q", i, p.ID, tc.wantIDs[i])
				}
				want, checked := tc.wantAt[i]
				if checked {
					if p.Interval != want.interval {
						t.Fatalf("plans[%d].Interval=%q want %q", i, p.Interval, want.interval)
					}
					if p.PriceCents != want.cents {
						t.Fatalf("plans[%d].PriceCents=%d want %d", i, p.PriceCents, want.cents)
					}
				}
				if p.Interval == IntervalMonth || p.Interval == "" {
					if monthDone {
						t.Fatalf("month row at index %d after a non-month row — month rows must stay first", i)
					}
					continue
				}
				monthDone = true
			}
		})
	}
}

// The public catalog is served `public, max-age=300`. Stripe price ids must not
// ride along into shared caches; clients get StripeConfigured instead.
func TestAppendPriceRowsStripsStripePriceIDs(t *testing.T) {
	h := &Handler{}
	got := h.appendPriceRows([]entitlement.Plan{{
		ID: "pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true,
		Prices: []entitlement.PlanPrice{monthPrice(1900, 7, "price_mo"), yearPrice(7900, "price_yr")},
	}})
	if len(got) != 2 {
		t.Fatalf("len=%d want 2", len(got))
	}
	for i, p := range got {
		for _, price := range p.Prices {
			if price.StripePriceID != "" {
				t.Fatalf("plans[%d].Prices leaks a stripe price id: %+v", i, price)
			}
		}
	}
}

func TestEngineCatalogStripsOfferStripePriceIDs(t *testing.T) {
	offer := sanitizeOfferForPublic(entitlement.Offer{
		ID: "course", StripePriceID: "price_private_reference", Visible: true, Active: true,
	})
	if got := offer.StripePriceID; got != "" {
		t.Fatalf("public offer leaked Stripe price id %q", got)
	}
	if !offer.StripeConfigured {
		t.Fatal("public offer did not expose configured checkout state")
	}
}

// A checkout for a cycle the plan does not sell must hard-fail — never silently
// create a subscription on a different cycle.
func TestYearCheckoutFailsClosedWithoutNormalizedCatalog(t *testing.T) {
	h := &Handler{}
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	p := &identitykit.Profile{ID: "prof-1"}

	for _, planID := range []string{"pro", "starter"} {
		_, _, _, err := h.createCheckoutSession(r, p, planID, "year", "", "", "")
		if !errors.Is(err, ErrInvalidPlan) {
			t.Fatalf("plan %s year checkout err=%v want ErrInvalidPlan", planID, err)
		}
	}
}

func TestWeekCheckoutFailsClosedWithoutNormalizedCatalog(t *testing.T) {
	h := &Handler{}
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	p := &identitykit.Profile{ID: "prof-1"}

	_, _, _, err := h.createCheckoutSession(r, p, "pro", "week", "", "", "")
	if !errors.Is(err, ErrInvalidPlan) {
		t.Fatalf("week checkout err=%v want ErrInvalidPlan", err)
	}
}

func TestCheckoutRejectsUnknownInterval(t *testing.T) {
	h := &Handler{}
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	p := &identitykit.Profile{ID: "prof-1"}

	for _, bad := range []string{"daily", "quarter", "lifetime", "yearly"} {
		_, _, _, err := h.createCheckoutSession(r, p, "pro", bad, "", "", "")
		if !errors.Is(err, ErrInvalidInterval) {
			t.Fatalf("interval %q err=%v want ErrInvalidInterval", bad, err)
		}
	}
}

func TestNormalizeInterval(t *testing.T) {
	cases := map[string]string{
		"":       IntervalMonth, // clients have always been allowed to omit it
		"month":  IntervalMonth,
		"MONTH":  IntervalMonth,
		" week ": IntervalWeek,
		"year":   IntervalYear,
		"decade": "",
	}
	for in, want := range cases {
		if got := normalizeInterval(in); got != want {
			t.Fatalf("normalizeInterval(%q)=%q want %q", in, got, want)
		}
	}
}

// A cycle must never borrow another cycle's Stripe price.
func TestStripePriceIDForNeverCrossesCycles(t *testing.T) {
	h := &Handler{}
	p := entitlement.Plan{ID: "pro", Prices: []entitlement.PlanPrice{monthPrice(1900, 7, "price_mo")}}

	if got := h.stripePriceIDFor(p, IntervalWeek); got != "" {
		t.Fatalf("week resolved %q — must not fall back to another cycle", got)
	}
	if got := h.stripePriceIDFor(p, IntervalMonth); got != "price_mo" {
		t.Fatalf("month resolved %q want price_mo", got)
	}
	if got := h.stripePriceIDFor(p, "nonsense"); got != "" {
		t.Fatalf("unknown interval resolved %q want empty", got)
	}
}

func TestStripePriceIDForActiveCycleWithoutPriceIDIsEmpty(t *testing.T) {
	h := &Handler{}
	p := entitlement.Plan{
		ID: PlanPro,
		Prices: []entitlement.PlanPrice{
			monthPrice(1700, 7, ""),
			yearPrice(7900, ""),
		},
	}

	if got := h.stripePriceIDFor(p, IntervalMonth); got != "" {
		t.Fatalf("active monthly row without a price id resolved %q", got)
	}
	if got := h.stripePriceIDFor(p, IntervalYear); got != "" {
		t.Fatalf("active annual row without a price id resolved %q", got)
	}
}

func TestPlanCheckoutPriceAvailableRequiresExactVisibleActivePrice(t *testing.T) {
	h := &Handler{}
	tests := []struct {
		name     string
		plan     entitlement.Plan
		interval string
		want     bool
	}{
		{
			name:     "plan without cycle prices is rejected",
			plan:     entitlement.Plan{ID: PlanPro, PriceCents: 1700, Visible: true, Active: true},
			interval: IntervalMonth,
			want:     false,
		},
		{
			name: "active cycle price",
			plan: entitlement.Plan{ID: PlanPro, Visible: true, Active: true, Prices: []entitlement.PlanPrice{
				monthPrice(1700, 7, "price_exact_mo"),
			}},
			interval: IntervalMonth,
			want:     true,
		},
		{
			name:     "missing annual amount",
			plan:     entitlement.Plan{ID: PlanPro, PriceCents: 1700, Visible: true, Active: true},
			interval: IntervalYear,
		},
		{
			name:     "inactive plan",
			plan:     entitlement.Plan{ID: PlanPro, PriceCents: 1700, Visible: true, Active: false},
			interval: IntervalMonth,
		},
		{
			name:     "hidden plan",
			plan:     entitlement.Plan{ID: PlanPro, PriceCents: 1700, Visible: false, Active: true},
			interval: IntervalMonth,
		},
		{
			name: "hidden cycle price",
			plan: entitlement.Plan{ID: PlanPro, Visible: true, Active: true, Prices: []entitlement.PlanPrice{
				{Interval: IntervalMonth, PriceCents: 1700, StripePriceID: "price_exact_mo", Active: true, Visible: false},
			}},
			interval: IntervalMonth,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := h.planCheckoutPriceAvailable(tc.plan, tc.interval); got != tc.want {
				t.Fatalf("planCheckoutPriceAvailable()=%v want %v", got, tc.want)
			}
		})
	}
}
