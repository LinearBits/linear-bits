package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestNormalizePromoCode(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		raw, want string
		ok        bool
	}{
		{"freemonth", "FREEMONTH", true},
		{"  FreeMonth \n", "FREEMONTH", true},
		{"month-7kq2xp", "MONTH-7KQ2XP", true},
		{"a_b", "A_B", true},
		{"ab", "AB", false},
		{"-LEADING", "-LEADING", false},
		{"HAS SPACE", "HAS SPACE", false},
		{"EMOJI🎁", "EMOJI🎁", false},
		{strings.Repeat("A", 32), strings.Repeat("A", 32), true},
		{strings.Repeat("A", 33), strings.Repeat("A", 33), false},
		{"", "", false},
	} {
		got, ok := NormalizePromoCode(tc.raw)
		if got != tc.want || ok != tc.ok {
			t.Errorf("NormalizePromoCode(%q) = %q, %v; want %q, %v", tc.raw, got, ok, tc.want, tc.ok)
		}
	}
}

func TestPromoHeadline(t *testing.T) {
	t.Parallel()
	for days, want := range map[int]string{
		1:   "First day free",
		7:   "First 7 days free",
		14:  "First 2 weeks free",
		27:  "First 27 days free",
		28:  "First month free",
		30:  "First month free",
		31:  "First month free",
		32:  "First 32 days free",
		365: "First 365 days free",
	} {
		if got := PromoHeadline(days); got != want {
			t.Errorf("PromoHeadline(%d) = %q, want %q", days, got, want)
		}
	}
}

func TestPromoSharePath(t *testing.T) {
	t.Parallel()
	if got := PromoSharePath("FREEMONTH"); got != "/pricing?promo=FREEMONTH" {
		t.Fatalf("PromoSharePath = %q", got)
	}
}

func livePromo() *PromoCode {
	return &PromoCode{
		ID: "11111111-1111-4111-8111-111111111111", Code: "FREEMONTH", TrialDays: 30,
		PlanIDs: []string{"pro"}, Intervals: []string{"month", "year"},
		NewCustomersOnly: true, PerCustomerLimit: 1, Active: true,
	}
}

func TestPromoIneligibilityDecisionTable(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 10, 29, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	two := 2
	base := promoCheck{PlanID: "pro", Interval: "month", Now: now, SignedIn: true}
	for _, tc := range []struct {
		name  string
		edit  func(*PromoCode)
		check func(*promoCheck)
		want  string
	}{
		{name: "live code applies", want: ""},
		{name: "unknown", edit: nil, want: PromoReasonUnknown},
		{name: "archived", edit: func(c *PromoCode) { c.ArchivedAt = &past }, want: PromoReasonInactive},
		{name: "switched off", edit: func(c *PromoCode) { c.Active = false }, want: PromoReasonInactive},
		{name: "not started", edit: func(c *PromoCode) { c.StartsAt = &future }, want: PromoReasonNotStarted},
		{name: "started", edit: func(c *PromoCode) { c.StartsAt = &past }, want: ""},
		{name: "expired", edit: func(c *PromoCode) { c.ExpiresAt = &past }, want: PromoReasonExpired},
		{name: "expires exactly now", edit: func(c *PromoCode) { c.ExpiresAt = &now }, want: PromoReasonExpired},
		{name: "plan not eligible", check: func(in *promoCheck) { in.PlanID = "starter" }, want: PromoReasonPlanNotEligible},
		{name: "preview without plan", check: func(in *promoCheck) { in.PlanID, in.Interval = "", "" }, want: ""},
		{name: "interval not eligible", check: func(in *promoCheck) { in.Interval = "week" }, want: PromoReasonIntervalNotEligible},
		{name: "exhausted", edit: func(c *PromoCode) { c.MaxRedemptions = &two },
			check: func(in *promoCheck) { in.Usage.Held = 2 }, want: PromoReasonExhausted},
		{name: "one slot left", edit: func(c *PromoCode) { c.MaxRedemptions = &two },
			check: func(in *promoCheck) { in.Usage.Held = 1 }, want: ""},
		{name: "already used", check: func(in *promoCheck) { in.Usage.Customer = 1 }, want: PromoReasonAlreadyUsed},
		{name: "second use allowed by limit", edit: func(c *PromoCode) { c.PerCustomerLimit = 2; c.NewCustomersOnly = false },
			check: func(in *promoCheck) { in.Usage.Customer = 1 }, want: ""},
		{name: "paid before", check: func(in *promoCheck) { in.PaidBefore = true }, want: PromoReasonNotNewCustomer},
		{name: "returning customers welcome", edit: func(c *PromoCode) { c.NewCustomersOnly = false },
			check: func(in *promoCheck) { in.PaidBefore = true }, want: ""},
		{name: "signed out skips per-customer checks", check: func(in *promoCheck) {
			in.SignedIn, in.PaidBefore, in.Usage.Customer = false, true, 3
		}, want: ""},
		{name: "inactive wins over expired", edit: func(c *PromoCode) { c.Active = false; c.ExpiresAt = &past }, want: PromoReasonInactive},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var c *PromoCode
			if tc.name != "unknown" {
				c = livePromo()
				if tc.edit != nil {
					tc.edit(c)
				}
			}
			in := base
			if tc.check != nil {
				tc.check(&in)
			}
			if got := promoIneligibility(c, in); got != tc.want {
				t.Fatalf("promoIneligibility = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestCheckoutTrialDays(t *testing.T) {
	t.Parallel()
	lookupErr := errors.New("stripe down")
	newOnly := livePromo()
	anyone := livePromo()
	anyone.NewCustomersOnly = false
	short := livePromo()
	short.TrialDays = 3
	for _, tc := range []struct {
		name      string
		planTrial int
		ever      bool
		err       error
		promo     *PromoCode
		want      int
		wantErr   error
		rejection string
	}{
		{name: "plan trial for a new customer", planTrial: 7, want: 7},
		{name: "plan trial spent", planTrial: 7, ever: true, want: 0},
		{name: "plan trial refuses on lookup error", planTrial: 7, err: lookupErr,
			wantErr: ErrTrialEligibilityUnavailable},
		{name: "no plan trial ignores lookup error", planTrial: 0, err: lookupErr, want: 0},
		{name: "code beats plan trial", planTrial: 7, promo: newOnly, want: 30},
		{name: "plan trial beats a shorter code", planTrial: 7, promo: short, want: 7},
		{name: "code on a plan without a trial", promo: newOnly, want: 30},
		{name: "new-customer code refuses a returning customer", planTrial: 7, ever: true, promo: newOnly,
			rejection: PromoReasonNotNewCustomer},
		{name: "new-customer code refuses on lookup error", promo: newOnly, err: lookupErr,
			wantErr: ErrPromoEligibilityUnavailable},
		{name: "open code gives its trial to a returning customer", planTrial: 7, ever: true, promo: anyone, want: 30},
		{name: "open code survives a lookup error", planTrial: 7, err: lookupErr, promo: anyone, want: 30},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := checkoutTrialDays(tc.planTrial, tc.ever, tc.err, tc.promo)
			var rejection *PromoRejection
			switch {
			case tc.rejection != "":
				if !errors.As(err, &rejection) || rejection.Reason != tc.rejection {
					t.Fatalf("err = %v, want rejection %q", err, tc.rejection)
				}
			case tc.wantErr != nil:
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("err = %v, want %v", err, tc.wantErr)
				}
			default:
				if err != nil || got != tc.want {
					t.Fatalf("checkoutTrialDays = %d, %v; want %d", got, err, tc.want)
				}
			}
		})
	}
}

func TestPromoNeedsSubscriptionLookup(t *testing.T) {
	t.Parallel()
	open := livePromo()
	open.NewCustomersOnly = false
	if promoNeedsSubscriptionLookup(0, nil) || promoNeedsSubscriptionLookup(0, open) {
		t.Fatal("no plan trial and no new-customer code must not call Stripe")
	}
	if !promoNeedsSubscriptionLookup(7, nil) || !promoNeedsSubscriptionLookup(0, livePromo()) {
		t.Fatal("a plan trial or a new-customer code needs the lookup")
	}
}

func TestDecoratePromoCheckoutRequiresTheCard(t *testing.T) {
	t.Parallel()
	params := &stripe.CheckoutSessionCreateParams{
		Metadata:         map[string]string{"profile_id": "p"},
		SubscriptionData: &stripe.CheckoutSessionCreateSubscriptionDataParams{Metadata: map[string]string{"profile_id": "p"}},
	}
	promo := livePromo()
	decoratePlanCheckout(params, 30)
	decoratePromoCheckout(params, promo, "", 30)
	if params.PaymentMethodCollection == nil || *params.PaymentMethodCollection != "always" {
		t.Fatal("a promo trial must collect the card up front")
	}
	if params.SubscriptionData.TrialPeriodDays == nil || *params.SubscriptionData.TrialPeriodDays != 30 {
		t.Fatal("trial_period_days not set")
	}
	for _, meta := range []map[string]string{params.Metadata, params.SubscriptionData.Metadata} {
		if meta[metaPromoCode] != "FREEMONTH" || meta[metaPromoCodeID] != promo.ID {
			t.Fatalf("metadata = %v, want promo_code and promo_code_id", meta)
		}
	}
	if params.Metadata[metaPromoInterval] != "month" || params.Metadata[metaPromoTrialDays] != "30" {
		t.Fatalf("session metadata = %v, want promo_interval=month promo_trial_days=30", params.Metadata)
	}
	if _, ok := params.SubscriptionData.Metadata[metaPromoTrialDays]; ok {
		t.Fatal("trial bookkeeping belongs on the session only")
	}
	if params.AllowPromotionCodes == nil || *params.AllowPromotionCodes {
		t.Fatal("a promo trial must not stack with a Stripe coupon")
	}

	untouched := &stripe.CheckoutSessionCreateParams{}
	decoratePromoCheckout(untouched, nil, "month", 0)
	if untouched.Metadata != nil || untouched.SubscriptionData != nil {
		t.Fatal("no code must leave the params alone")
	}
}

func TestPromoSubscriptionOutcome(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		status  stripe.SubscriptionStatus
		deleted bool
		want    string
	}{
		{stripe.SubscriptionStatusTrialing, false, ""},
		{stripe.SubscriptionStatusActive, false, promoOutcomeConverted},
		{stripe.SubscriptionStatusPastDue, false, ""},
		{stripe.SubscriptionStatusCanceled, false, promoOutcomeCanceled},
		{stripe.SubscriptionStatusIncompleteExpired, false, promoOutcomeCanceled},
		{stripe.SubscriptionStatusTrialing, true, promoOutcomeCanceled},
	} {
		if got := promoSubscriptionOutcome(tc.status, tc.deleted); got != tc.want {
			t.Errorf("promoSubscriptionOutcome(%s, %v) = %q, want %q", tc.status, tc.deleted, got, tc.want)
		}
	}
}

// fakePromoStore is an in-memory PromoCodes.
type fakePromoStore struct {
	codes      map[string]*PromoCode
	usage      PromoUsage
	paidBefore bool
	findErr    error

	trialing []PromoTrialStart
	outcomes []string
	markErr  error
}

func (f *fakePromoStore) FindPromoCode(_ context.Context, code string) (*PromoCode, error) {
	if f.findErr != nil {
		return nil, f.findErr
	}
	return f.codes[code], nil
}
func (f *fakePromoStore) PromoCodeUsage(context.Context, string, string) (PromoUsage, error) {
	return f.usage, nil
}
func (f *fakePromoStore) CustomerPaidBefore(context.Context, string) (bool, error) {
	return f.paidBefore, nil
}
func (f *fakePromoStore) ReservePromoRedemption(_ context.Context, res PromoReservation, check func(*PromoCode, PromoUsage) string) (string, string, error) {
	for _, c := range f.codes {
		if c.ID == res.PromoCodeID {
			if reason := check(c, f.usage); reason != "" {
				return "", reason, nil
			}
			return "redemption-1", "", nil
		}
	}
	return "", PromoReasonUnknown, nil
}
func (f *fakePromoStore) ReleasePromoRedemption(context.Context, string) error { return nil }
func (f *fakePromoStore) AttachPromoCheckoutSession(context.Context, string, string) error {
	return nil
}
func (f *fakePromoStore) SupersedePromoSessions(context.Context, string) ([]string, error) {
	return nil, nil
}
func (f *fakePromoStore) MarkPromoTrialing(_ context.Context, rec PromoTrialStart) error {
	f.trialing = append(f.trialing, rec)
	return f.markErr
}
func (f *fakePromoStore) MarkPromoSubscription(_ context.Context, subID, promoID, profileID, outcome string) error {
	f.outcomes = append(f.outcomes, subID+"|"+promoID+"|"+profileID+"|"+outcome)
	return f.markErr
}

func promoMux(store PromoCodes, viewer *identitykit.Profile) *http.ServeMux {
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: viewer}, checkoutEnabledConfig())
	if store != nil {
		WithPromoCodes(store)(h)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func getPreview(t *testing.T, mux *http.ServeMux, path string) (int, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	var body map[string]any
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode %s: %v", rec.Body.String(), err)
		}
		if cc := rec.Header().Get("Cache-Control"); cc != "private, no-store" {
			t.Fatalf("Cache-Control = %q, want private, no-store", cc)
		}
	}
	return rec.Code, body
}

func TestPromoPreviewAnswersTheContract(t *testing.T) {
	t.Parallel()
	store := &fakePromoStore{codes: map[string]*PromoCode{"FREEMONTH": livePromo()}}
	store.codes["FREEMONTH"].Description = "A month on us."
	mux := promoMux(store, nil)

	code, body := getPreview(t, mux, "/api/billing/promo-codes/freemonth?plan_id=pro&interval=month")
	if code != http.StatusOK || body["valid"] != true {
		t.Fatalf("status=%d body=%v, want a valid code", code, body)
	}
	for key, want := range map[string]any{
		"code": "FREEMONTH", "trial_days": float64(30), "headline": "First month free",
		"description": "A month on us.", "card_required": true, "expires_at": nil,
	} {
		if body[key] != want {
			t.Errorf("%s = %v, want %v", key, body[key], want)
		}
	}
	// Capacity and per-customer terms are the operator's, not the visitor's.
	for _, leak := range []string{"max_redemptions", "per_customer_limit", "id", "new_customers_only", "campaign"} {
		if _, ok := body[leak]; ok {
			t.Errorf("preview leaks %q", leak)
		}
	}

	if code, body = getPreview(t, mux, "/api/billing/promo-codes/NOPE123"); code != http.StatusOK ||
		body["valid"] != false || body["reason"] != PromoReasonUnknown || body["message"] == "" {
		t.Fatalf("unknown code: status=%d body=%v", code, body)
	}
	if code, body = getPreview(t, mux, "/api/billing/promo-codes/FREEMONTH?interval=week"); body["reason"] != PromoReasonIntervalNotEligible {
		t.Fatalf("weekly: status=%d body=%v", code, body)
	}
	if code, body = getPreview(t, mux, "/api/billing/promo-codes/FREEMONTH?interval=fortnight"); body["reason"] != PromoReasonIntervalNotEligible {
		t.Fatalf("bogus interval: status=%d body=%v", code, body)
	}
	if code, _ = getPreview(t, mux, "/api/billing/promo-codes/x!"); code != http.StatusNotFound {
		t.Fatalf("malformed code status = %d, want 404", code)
	}
}

func TestPromoPreviewUsesTheSessionWhenPresent(t *testing.T) {
	t.Parallel()
	viewer := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}
	store := &fakePromoStore{codes: map[string]*PromoCode{"FREEMONTH": livePromo()}, paidBefore: true}
	if _, body := getPreview(t, promoMux(store, nil), "/api/billing/promo-codes/FREEMONTH"); body["valid"] != true {
		t.Fatalf("signed out: %v, want valid (new-customer check needs an account)", body)
	}
	if _, body := getPreview(t, promoMux(store, viewer), "/api/billing/promo-codes/FREEMONTH"); body["reason"] != PromoReasonNotNewCustomer {
		t.Fatalf("signed in, paid before: %v", body)
	}
	used := &fakePromoStore{codes: store.codes, usage: PromoUsage{Customer: 1}}
	if _, body := getPreview(t, promoMux(used, viewer), "/api/billing/promo-codes/FREEMONTH"); body["reason"] != PromoReasonAlreadyUsed {
		t.Fatalf("signed in, used: %v", body)
	}
}

func TestPromoPreviewWithoutAStoreKnowsNoCodes(t *testing.T) {
	t.Parallel()
	if code, body := getPreview(t, promoMux(nil, nil), "/api/billing/promo-codes/FREEMONTH"); code != http.StatusOK ||
		body["valid"] != false || body["reason"] != PromoReasonUnknown {
		t.Fatalf("status=%d body=%v", code, body)
	}
}

func TestPromoPreviewStoreFailureIs503(t *testing.T) {
	t.Parallel()
	mux := promoMux(&fakePromoStore{findErr: errors.New("db down")}, nil)
	if code, _ := getPreview(t, mux, "/api/billing/promo-codes/FREEMONTH"); code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", code)
	}
}

func postCheckout(t *testing.T, mux *http.ServeMux, body string) (int, map[string]any) {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	var out map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

func TestCheckoutRefusesAPromoCodeItCannotApply(t *testing.T) {
	t.Parallel()
	viewer := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}
	expired := livePromo()
	past := time.Now().Add(-time.Hour)
	expired.ExpiresAt = &past
	store := &fakePromoStore{codes: map[string]*PromoCode{"FREEMONTH": livePromo(), "OLDCODE": expired}}
	for _, tc := range []struct {
		name, body, reason string
		store              PromoCodes
	}{
		{"offer checkout", `{"kind":"offer","id":"pack","promo_code":"FREEMONTH"}`, PromoReasonPlanNotEligible, store},
		{"malformed code", `{"plan_id":"pro","interval":"month","promo_code":"!!"}`, PromoReasonUnknown, store},
		{"unknown code", `{"plan_id":"pro","interval":"month","promo_code":"NOPE123"}`, PromoReasonUnknown, store},
		{"expired code", `{"plan_id":"pro","interval":"month","promo_code":"oldcode"}`, PromoReasonExpired, store},
		{"wrong plan", `{"plan_id":"starter","interval":"month","promo_code":"FREEMONTH"}`, PromoReasonPlanNotEligible, store},
		{"wrong cycle", `{"plan_id":"pro","interval":"week","promo_code":"FREEMONTH"}`, PromoReasonIntervalNotEligible, store},
		{"no store", `{"plan_id":"pro","interval":"month","promo_code":"FREEMONTH"}`, PromoReasonUnknown, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			code, body := postCheckout(t, promoMux(tc.store, viewer), tc.body)
			if code != http.StatusUnprocessableEntity || body["reason"] != tc.reason || body["error"] == "" {
				t.Fatalf("status=%d body=%v, want 422 reason %q", code, body, tc.reason)
			}
		})
	}
}

func TestCheckoutPromoStoreFailureIs503(t *testing.T) {
	t.Parallel()
	viewer := &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}
	mux := promoMux(&fakePromoStore{findErr: errors.New("db down")}, viewer)
	if code, _ := postCheckout(t, mux, `{"plan_id":"pro","interval":"month","promo_code":"FREEMONTH"}`); code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", code)
	}
}

func TestPromoStripeIdempotencyIntentIncludesTheCode(t *testing.T) {
	t.Parallel()
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	r.Header.Set("Idempotency-Key", "client-key")
	plain := stripeCheckoutIdempotencyKey(r, "p", "plan:pro:standard:month:hosted")
	withCode := stripeCheckoutIdempotencyKey(r, "p", "plan:pro:standard:month:hosted:promo:FREEMONTH")
	if plain == "" || plain == withCode {
		t.Fatal("a checkout with a code must not replay the session made without it")
	}
}

func TestPromoWebhookBookkeeping(t *testing.T) {
	t.Parallel()
	store := &fakePromoStore{markErr: errors.New("db down")}
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithPromoCodes(store)(h)
	promoID := livePromo().ID
	profileID := "22222222-2222-4222-8222-222222222222"

	// A plan session with no code is not a redemption.
	_ = h.recordPromoCheckoutCompleted(context.Background(), &stripe.CheckoutSession{
		ID: "cs_plain", Mode: stripe.CheckoutSessionModeSubscription, Metadata: map[string]string{"plan_id": "pro"},
	})
	// A tampered id never reaches SQL.
	_ = h.recordPromoCheckoutCompleted(context.Background(), &stripe.CheckoutSession{
		ID: "cs_bad", Mode: stripe.CheckoutSessionModeSubscription,
		Metadata: map[string]string{metaPromoCodeID: "not-a-uuid"},
	})
	_ = h.recordPromoCheckoutCompleted(context.Background(), &stripe.CheckoutSession{
		ID: "cs_promo", Mode: stripe.CheckoutSessionModeSubscription, ClientReferenceID: profileID,
		Subscription: &stripe.Subscription{ID: "sub_1"},
		Metadata: map[string]string{
			"plan_id": "pro", metaPromoCodeID: promoID, metaPromoCode: "FREEMONTH",
			metaPromoInterval: "year", metaPromoTrialDays: "30",
		},
	})
	if len(store.trialing) != 1 {
		t.Fatalf("trialing marks = %v, want exactly the promo session", store.trialing)
	}
	want := PromoTrialStart{
		CheckoutSessionID: "cs_promo", StripeSubscriptionID: "sub_1", PromoCodeID: promoID,
		ProfileID: profileID, PlanID: "pro", Interval: "year", TrialDays: 30,
	}
	if store.trialing[0] != want {
		t.Fatalf("trialing mark = %+v, want %+v", store.trialing[0], want)
	}

	meta := map[string]string{metaPromoCodeID: promoID, "profile_id": profileID}
	_ = h.recordPromoSubscriptionOutcome(context.Background(), &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusTrialing, Metadata: meta}, false)
	_ = h.recordPromoSubscriptionOutcome(context.Background(), &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusActive, Metadata: meta}, false)
	_ = h.recordPromoSubscriptionOutcome(context.Background(), &stripe.Subscription{ID: "sub_2", Status: stripe.SubscriptionStatusActive}, false)
	_ = h.recordPromoSubscriptionOutcome(context.Background(), &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusCanceled, Metadata: meta}, true)
	wantOutcomes := []string{
		"sub_1|" + promoID + "|" + profileID + "|converted",
		"sub_1|" + promoID + "|" + profileID + "|canceled",
	}
	if strings.Join(store.outcomes, ",") != strings.Join(wantOutcomes, ",") {
		t.Fatalf("outcomes = %v, want %v", store.outcomes, wantOutcomes)
	}

	// No store: every hook is a no-op.
	bare := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	_ = bare.recordPromoCheckoutCompleted(context.Background(), &stripe.CheckoutSession{ID: "cs", Metadata: map[string]string{metaPromoCodeID: promoID}})
	_ = bare.recordPromoSubscriptionOutcome(context.Background(), &stripe.Subscription{ID: "sub", Metadata: meta, Status: stripe.SubscriptionStatusActive}, false)
}
