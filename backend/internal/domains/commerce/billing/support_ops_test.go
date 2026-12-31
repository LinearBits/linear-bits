package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The refund path is the one place in this service where a bad request moves
// real money, so the guards get their own tests. Every case here stops before
// the Stripe call — none of these tests can reach the network.

type supportOpsStoreSpy struct {
	refunds   []RefundRecord
	audits    []SupportAuditEntry
	subEvents []SubscriptionEvent
	email     string
}

func (s *supportOpsStoreSpy) RecordRefund(_ context.Context, rec RefundRecord) error {
	s.refunds = append(s.refunds, rec)
	return nil
}

func (s *supportOpsStoreSpy) ListRefunds(context.Context, string, int) ([]RefundRecord, error) {
	return s.refunds, nil
}

func (s *supportOpsStoreSpy) RecordSupportAudit(_ context.Context, e SupportAuditEntry) error {
	s.audits = append(s.audits, e)
	return nil
}

func (s *supportOpsStoreSpy) ProfileEmail(context.Context, string) (string, error) {
	return s.email, nil
}

func (s *supportOpsStoreSpy) RecordSubscriptionEvent(_ context.Context, ev SubscriptionEvent) error {
	s.subEvents = append(s.subEvents, ev)
	return nil
}

func supportOpsHandler(t *testing.T, actor *identitykit.Profile, state *BillingState) (*Handler, *http.ServeMux) {
	t.Helper()
	h := NewHandler(authoritativeBillingStore{state: state}, addonTestAuth{p: actor}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{})(h)
	mux := http.NewServeMux()
	h.Register(mux)
	return h, mux
}

func billingManagerProfile() *identitykit.Profile {
	return &identitykit.Profile{ID: "admin-1", Email: "ops@example.com", IsAdmin: true, AdminRole: "owner"}
}

func post(mux *http.ServeMux, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestRefundRequiresBillingManager(t *testing.T) {
	learner := &identitykit.Profile{ID: "learner-1"}
	_, mux := supportOpsHandler(t, learner, &BillingState{ProfileID: "target-1", StripeCustomerID: "cus_1"})

	for _, path := range []string{
		"/api/billing/admin/refund/target-1",
		"/api/billing/admin/cancel/target-1",
		"/api/billing/admin/trial/target-1",
	} {
		if rec := post(mux, path, `{}`); rec.Code != http.StatusForbidden {
			t.Fatalf("%s: got %d, want 403 for a non-billing-manager", path, rec.Code)
		}
	}

	req := httptest.NewRequest(http.MethodGet, "/api/billing/admin/payments/target-1", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("payments: got %d, want 403 for a non-billing-manager", rec.Code)
	}
}

func TestRefundRejectsBadRequestsBeforeCallingStripe(t *testing.T) {
	_, mux := supportOpsHandler(t, billingManagerProfile(),
		&BillingState{ProfileID: "target-1", StripeCustomerID: "cus_1"})

	cases := []struct {
		name string
		body string
		want int
	}{
		{"missing charge id", `{"reason":"duplicate"}`, http.StatusBadRequest},
		{"unknown reason", `{"charge_id":"ch_1","reason":"because"}`, http.StatusBadRequest},
		{"negative amount", `{"charge_id":"ch_1","amount_cents":-500}`, http.StatusBadRequest},
		{"malformed json", `{`, http.StatusBadRequest},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if rec := post(mux, "/api/billing/admin/refund/target-1", tc.body); rec.Code != tc.want {
				t.Fatalf("got %d, want %d — body %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestSupportOpsRejectUnknownProfile(t *testing.T) {
	_, mux := supportOpsHandler(t, billingManagerProfile(), nil)
	if rec := post(mux, "/api/billing/admin/refund/ghost", `{"charge_id":"ch_1"}`); rec.Code != http.StatusNotFound {
		t.Fatalf("got %d, want 404 for an unknown profile", rec.Code)
	}
}

func TestCancelAndTrialRequireASubscription(t *testing.T) {
	_, mux := supportOpsHandler(t, billingManagerProfile(),
		&BillingState{ProfileID: "target-1", StripeCustomerID: "cus_1"})

	if rec := post(mux, "/api/billing/admin/cancel/target-1", `{}`); rec.Code != http.StatusConflict {
		t.Fatalf("cancel: got %d, want 409 with no subscription on file", rec.Code)
	}
	if rec := post(mux, "/api/billing/admin/trial/target-1", `{"days":7}`); rec.Code != http.StatusConflict {
		t.Fatalf("trial: got %d, want 409 with no subscription on file", rec.Code)
	}
}

func TestTrialExtensionIsBounded(t *testing.T) {
	_, mux := supportOpsHandler(t, billingManagerProfile(),
		&BillingState{ProfileID: "target-1", StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1"})

	// A goodwill button that can hand out a year of Pro is a comp with no
	// audit story; anything past the cap has to go through the comp path.
	for _, days := range []int{0, -3, maxTrialExtensionDays + 1, 3650} {
		body, err := json.Marshal(map[string]int{"days": days})
		if err != nil {
			t.Fatal(err)
		}
		rec := post(mux, "/api/billing/admin/trial/target-1", string(body))
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("days=%d: got %d, want 400", days, rec.Code)
		}
	}
}

func TestRefundIdempotencyKeyIsStablePerIntent(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/", nil)
	first := refundIdempotencyKey(req, "ch_1", 500)
	second := refundIdempotencyKey(req, "ch_1", 500)
	if first != second {
		t.Fatalf("same charge+amount produced different keys: %q vs %q", first, second)
	}
	// A deliberate second partial refund of a different amount must not be
	// swallowed as a duplicate of the first.
	if refundIdempotencyKey(req, "ch_1", 250) == first {
		t.Fatal("a different amount reused the first refund's idempotency key")
	}

	if got := refundIdempotencyKey(req, "ch_1", 500); got != "refund:ch_1:500" {
		t.Fatalf("fallback key without a client key = %q", got)
	}
}

func TestRefundIdempotencyKeyBindsClientKeyToChargeAndAmount(t *testing.T) {
	withKey := func(key string) *http.Request {
		r := httptest.NewRequest(http.MethodPost, "/", nil)
		r.Header.Set("Idempotency-Key", key)
		return r
	}
	first := refundIdempotencyKey(withKey("operator-supplied"), "ch_1", 500)
	if first == "operator-supplied" || !strings.HasPrefix(first, "refund:") {
		t.Fatalf("client key forwarded verbatim or unprefixed: %q", first)
	}
	if retry := refundIdempotencyKey(withKey("operator-supplied"), "ch_1", 500); retry != first {
		t.Fatalf("an exact retry produced a different key: %q vs %q", retry, first)
	}
	if refundIdempotencyKey(withKey("operator-supplied"), "ch_1", 250) == first {
		t.Fatal("same client key with a different amount reused the Stripe key")
	}
	if refundIdempotencyKey(withKey("operator-supplied"), "ch_2", 500) == first {
		t.Fatal("same client key on a different charge reused the Stripe key")
	}
	if refundIdempotencyKey(withKey("another-key"), "ch_1", 500) == first {
		t.Fatal("a different client key collapsed onto the first refund")
	}
	if refundIdempotencyKey(httptest.NewRequest(http.MethodPost, "/", nil), "ch_1", 500) == first {
		t.Fatal("client-keyed refund collided with the no-key fallback")
	}
}

func TestFormatMoneyUsesCurrencyExponent(t *testing.T) {
	cases := []struct {
		minor    int64
		currency string
		want     string
	}{
		{12345, "usd", "123.45 USD"},
		{5, "eur", "0.05 EUR"},
		{0, "usd", "0.00 USD"},
		{-250, "usd", "-2.50 USD"},
		{1500, "jpy", "1500 JPY"},
		{1500, "KRW", "1500 KRW"},
		{12345, "kwd", "12.345 KWD"},
		{7, "bhd", "0.007 BHD"},
		{900719925474099123, "usd", "9007199254740991.23 USD"},
	}
	for _, c := range cases {
		if got := formatMoney(c.minor, c.currency); got != c.want {
			t.Errorf("formatMoney(%d, %q) = %q, want %q", c.minor, c.currency, got, c.want)
		}
	}
}

func TestChargeToViewComputesRefundableRemainder(t *testing.T) {
	view := chargeToView(&stripe.Charge{
		ID: "ch_1", Amount: 5000, AmountRefunded: 1500, Currency: stripe.CurrencyUSD,
	})
	if view.RefundableCents != 3500 {
		t.Fatalf("refundable=%d, want 3500", view.RefundableCents)
	}

	// A charge Stripe already marks fully refunded must offer nothing, even if
	// the amounts look like there is a remainder.
	full := chargeToView(&stripe.Charge{ID: "ch_2", Amount: 5000, AmountRefunded: 0, Refunded: true})
	if full.RefundableCents != 0 {
		t.Fatalf("a refunded charge offered %d refundable", full.RefundableCents)
	}
}

func TestLifecycleMailIsSkippedWithoutARecipient(t *testing.T) {
	// A missing address must not panic or send to an empty string; the webhook
	// path that calls this cannot afford either.
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	spy := &supportOpsStoreSpy{email: ""}
	WithSupportOpsStore(spy)(h)
	WithLifecycleMailer(failingMailer{t: t})(h)

	h.notifyTrialWillEnd(context.Background(), &stripe.Subscription{
		Customer: &stripe.Customer{ID: "cus_missing"},
	})
	h.notifyPaymentFailed(context.Background(), &stripe.Invoice{
		Customer: &stripe.Customer{ID: "cus_missing"},
	})
	h.notifySubscriptionCanceled(context.Background(), &stripe.Subscription{
		Customer: &stripe.Customer{ID: "cus_missing"},
	})
}

type failingMailer struct{ t *testing.T }

func (failingMailer) Available() bool { return true }

func (m failingMailer) SendNotification(context.Context, string, LifecycleMail) error {
	m.t.Fatal("lifecycle mail sent with no resolvable recipient")
	return nil
}

func TestTruncateUTF8DoesNotSplitRunes(t *testing.T) {
	if got := truncateUTF8("ab€", 4); got != "ab" {
		t.Fatalf("truncateUTF8 split a rune: %q", got)
	}
	if got := truncateUTF8("abc", 10); got != "abc" {
		t.Fatalf("short input changed: %q", got)
	}
}

// The ops refund totals are USD only: a regional-price refund is in the
// customer's own currency, so it is counted apart instead of summed as cents.
func TestRefundSummarySumsUSDAndCountsTheRestPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	before, err := repo.RefundSummary(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []struct {
		id       string
		currency string
		cents    int
		age      string
	}{
		{"re_usd_recent_" + profileID, "usd", 500, "1 day"},
		{"re_inr_recent_" + profileID, "inr", 90000, "1 day"},
		{"re_usd_old_" + profileID, "usd", 300, "90 days"},
		{"re_jpy_old_" + profileID, "jpy", 1200, "90 days"},
	} {
		if _, err := pool.Exec(ctx, `
insert into billing.refunds (profile_id, stripe_refund_id, amount_cents, currency, created_at)
values ($1::uuid, $2, $3, $4, now() - $5::interval)`, profileID, row.id, row.cents, row.currency, row.age); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.refunds where profile_id = $1::uuid`, profileID)
	})
	after, err := repo.RefundSummary(ctx)
	if err != nil {
		t.Fatal(err)
	}
	got := RefundTotals{
		Count30d:       after.Count30d - before.Count30d,
		AmountCents30d: after.AmountCents30d - before.AmountCents30d,
		NonUSDCount30d: after.NonUSDCount30d - before.NonUSDCount30d,
		CountAll:       after.CountAll - before.CountAll,
		AmountCentsAll: after.AmountCentsAll - before.AmountCentsAll,
		NonUSDCountAll: after.NonUSDCountAll - before.NonUSDCountAll,
	}
	want := RefundTotals{
		Count30d: 2, AmountCents30d: 500, NonUSDCount30d: 1,
		CountAll: 4, AmountCentsAll: 800, NonUSDCountAll: 2,
	}
	if got != want {
		t.Fatalf("refund totals moved by %+v, want %+v", got, want)
	}
}

func TestBillingManagerCannotRefundOrExtendTheirOwnAccount(t *testing.T) {
	manager := &identitykit.Profile{ID: "admin-1", Email: "ops@example.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleBilling: identitykit.GrantManage}}
	_, mux := supportOpsHandler(t, manager,
		&BillingState{ProfileID: "admin-1", StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1"})
	for _, path := range []string{"/api/billing/admin/refund/admin-1", "/api/billing/admin/trial/ADMIN-1"} {
		if rec := post(mux, path, `{"charge_id":"ch_1","days":7}`); rec.Code != http.StatusForbidden {
			t.Fatalf("%s: got %d, want 403 for a self-serve support action", path, rec.Code)
		}
	}
	if rec := post(mux, "/api/billing/admin/cancel/admin-1", `{"resume":true}`); rec.Code != http.StatusForbidden {
		t.Fatalf("self resume: got %d, want 403 for a non-owner billing manager", rec.Code)
	}

	_, ownerMux := supportOpsHandler(t, billingManagerProfile(),
		&BillingState{ProfileID: "admin-1", StripeCustomerID: "cus_1"})
	if rec := post(ownerMux, "/api/billing/admin/cancel/admin-1", `{"resume":true,"immediate":true}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("contradictory resume+immediate: got %d, want 400", rec.Code)
	}
	if rec := post(ownerMux, "/api/billing/admin/trial/admin-1", `{"days":7}`); rec.Code != http.StatusConflict {
		t.Fatalf("owner self trial: got %d, want the 409 past the guard", rec.Code)
	}
	if rec := post(ownerMux, "/api/billing/admin/cancel/admin-1", `{"resume":true}`); rec.Code != http.StatusConflict {
		t.Fatalf("owner self resume: got %d, want the 409 past the guard", rec.Code)
	}
}

// Support's immediate cancel clears the plan locally before Stripe's deletion
// webhook lands, and the webhook only confirms a cancellation for the plan
// subscription still on file. The customer who asked support to stop billing
// was never told it worked: the handler has to send the confirmation, once.
func TestSupportImmediateCancelConfirmsTheCancellationOnce(t *testing.T) {
	canceled, err := json.Marshal(map[string]any{
		"id": "sub_plan", "object": "subscription", "status": "canceled", "customer": "cus_1",
		"metadata": map[string]any{"profile_id": "profile-1"},
		"items": map[string]any{"object": "list", "data": []any{map[string]any{
			"id": "si_plan", "object": "subscription_item",
			"price": map[string]any{"id": "price_pro", "object": "price"},
		}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/subscriptions/sub_plan" {
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(canceled)
	}))
	store := &conditionalClearStore{scopedStore: &scopedStore{state: proSubscriberState()}}
	h := NewHandler(store, addonTestAuth{p: billingManagerProfile()}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "member@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := post(mux, "/api/billing/admin/cancel/profile-1", `{"immediate":true}`); rec.Code != http.StatusOK {
		t.Fatalf("immediate cancel = %d %s", rec.Code, rec.Body.String())
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls = %d, want the plan cleared locally", store.clearedCalls)
	}
	if len(mailer.sent) != 1 || !strings.Contains(mailer.sent[0].Title, "has ended") {
		t.Fatalf("sent = %+v, want one cancellation confirmation", mailer.sent)
	}

	// Stripe's deletion event for the same subscription must not mail again.
	code, applyErr := h.applyWebhookEvent(scopedRequest(), stripe.Event{
		ID: "evt_deleted", Type: "customer.subscription.deleted", Data: &stripe.EventData{Raw: canceled},
	})
	if code != 0 || applyErr != nil {
		t.Fatalf("deletion webhook = (%d, %v)", code, applyErr)
	}
	if len(mailer.sent) != 1 {
		t.Fatalf("sent %d cancellation mails, want exactly 1", len(mailer.sent))
	}
}

// conditionalClearStore ends the plan only while the subscription is still the
// one on file, and says whether it did, as the Postgres repository does.
type conditionalClearStore struct {
	*scopedStore
	mu sync.Mutex
}

func (s *conditionalClearStore) ClearPlanSubscription(ctx context.Context, profileID, subscriptionID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.state == nil || s.state.StripeSubscriptionID != subscriptionID {
		return false, nil
	}
	return true, s.scopedStore.ClearSubscription(ctx, profileID)
}

// Stripe's deletion webhook can land while support's cancel is still waiting
// on Stripe: the webhook ends the plan and confirms it, and the handler's own
// apply then finds nothing left to clear. It must not mail a second time.
func TestSupportImmediateCancelAfterTheDeletionWebhookDoesNotMailAgain(t *testing.T) {
	canceled, err := json.Marshal(map[string]any{
		"id": "sub_plan", "object": "subscription", "status": "canceled", "customer": "cus_1",
		"metadata": map[string]any{"profile_id": "profile-1"},
		"items": map[string]any{"object": "list", "data": []any{map[string]any{
			"id": "si_plan", "object": "subscription_item",
			"price": map[string]any{"id": "price_pro", "object": "price"},
		}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	// The Stripe client binds its backend when the handler is built, so the
	// fake goes in first; the deletion it delivers needs the handler itself.
	var h *Handler
	var webhookCode int
	var webhookErr error
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/subscriptions/sub_plan" {
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
			return
		}
		if r.Method == http.MethodDelete {
			// The deletion event is delivered and applied before Stripe answers
			// support's cancel call.
			webhookCode, webhookErr = h.applyWebhookEvent(scopedRequest(), stripe.Event{
				ID: "evt_deleted_first", Type: "customer.subscription.deleted",
				Data: &stripe.EventData{Raw: canceled},
			})
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(canceled)
	}))
	store := &conditionalClearStore{scopedStore: &scopedStore{state: proSubscriberState()}}
	h = NewHandler(store, addonTestAuth{p: billingManagerProfile()}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "member@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := post(mux, "/api/billing/admin/cancel/profile-1", `{"immediate":true}`); rec.Code != http.StatusOK {
		t.Fatalf("immediate cancel = %d %s", rec.Code, rec.Body.String())
	}
	if webhookCode != 0 || webhookErr != nil {
		t.Fatalf("deletion webhook = (%d, %v)", webhookCode, webhookErr)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls = %d, want the plan cleared once", store.clearedCalls)
	}
	if len(mailer.sent) != 1 || !strings.Contains(mailer.sent[0].Title, "has ended") {
		t.Fatalf("sent = %+v, want exactly one cancellation confirmation", mailer.sent)
	}
}

// A cancel at period end has not ended anything yet: the deletion webhook
// confirms it when the period runs out.
func TestSupportPeriodEndCancelSendsNoEndedMailYet(t *testing.T) {
	active, err := json.Marshal(map[string]any{
		"id": "sub_plan", "object": "subscription", "status": "active", "customer": "cus_1",
		"cancel_at_period_end": true, "metadata": map[string]any{"profile_id": "profile-1"},
		"items": map[string]any{"object": "list", "data": []any{map[string]any{
			"id": "si_plan", "object": "subscription_item",
			"price": map[string]any{"id": "price_pro", "object": "price"},
		}}},
	})
	if err != nil {
		t.Fatal(err)
	}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(active)
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, addonTestAuth{p: billingManagerProfile()}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "member@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	if rec := post(mux, "/api/billing/admin/cancel/profile-1", `{}`); rec.Code != http.StatusOK {
		t.Fatalf("period-end cancel = %d %s", rec.Code, rec.Body.String())
	}
	if len(mailer.sent) != 0 {
		t.Fatalf("sent = %+v, want no ended mail before the period ends", mailer.sent)
	}
}

func TestChargeToViewOffersNoRefundOnAFailedCharge(t *testing.T) {
	// Dunning leaves failed charges in the list; no money moved, so the panel
	// must not offer a Refund button that Stripe would reject.
	view := chargeToView(&stripe.Charge{ID: "ch_f", Amount: 1700, Status: stripe.ChargeStatusFailed})
	if view.RefundableCents != 0 {
		t.Fatalf("failed charge offered %d refundable, want 0", view.RefundableCents)
	}
	ok := chargeToView(&stripe.Charge{ID: "ch_s", Amount: 1700, Status: stripe.ChargeStatusSucceeded})
	if ok.RefundableCents != 1700 {
		t.Fatalf("succeeded charge refundable=%d, want 1700", ok.RefundableCents)
	}
}

type ctxRecordingSupportStore struct {
	supportOpsStoreSpy
	auditCtxErr error
}

func (s *ctxRecordingSupportStore) RecordSupportAudit(ctx context.Context, e SupportAuditEntry) error {
	s.auditCtxErr = ctx.Err()
	return s.supportOpsStoreSpy.RecordSupportAudit(ctx, e)
}

// The audit row follows a Stripe change that has already happened, so an
// operator closing the tab (or the route deadline) must not drop it.
func TestSupportAuditSurvivesACanceledRequest(t *testing.T) {
	store := &ctxRecordingSupportStore{}
	h := &Handler{support: store}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	req := httptest.NewRequest(http.MethodPost, "/api/billing/admin/refund/profile-1", nil).WithContext(ctx)
	h.recordSupportAudit(req, billingManagerProfile(), SupportAuditEntry{Action: "billing_refund"})
	if store.auditCtxErr != nil {
		t.Fatalf("audit write ran on a canceled context: %v", store.auditCtxErr)
	}
	if len(store.audits) != 1 {
		t.Fatalf("audits = %d, want 1", len(store.audits))
	}
}

// The UUID parser also takes a hyphen-less spelling, so a string compare let a
// billing manager refund or extend their own account by writing it that way.
func TestRefuseSelfSupportComparesIDsAsUUIDs(t *testing.T) {
	const self = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	actor := &identitykit.Profile{ID: self, IsAdmin: true, AdminRole: identitykit.RoleAdmin}
	for _, target := range []string{self, strings.ToUpper(self), strings.ReplaceAll(self, "-", "")} {
		req := httptest.NewRequest(http.MethodPost, "/api/billing/admin/refund/"+target, nil)
		req.SetPathValue("id", target)
		rec := httptest.NewRecorder()
		if !refuseSelfSupport(rec, actor, req) || rec.Code != http.StatusForbidden {
			t.Fatalf("self target %q not refused (status %d)", target, rec.Code)
		}
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/admin/refund/x", nil)
	req.SetPathValue("id", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
	if refuseSelfSupport(httptest.NewRecorder(), actor, req) {
		t.Fatal("another account was refused")
	}
}
