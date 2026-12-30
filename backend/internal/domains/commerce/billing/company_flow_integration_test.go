package billing

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stripe/stripe-go/v82/webhook"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// companyStripe is a Stripe account holding one company's objects.
type companyStripe struct {
	mu          sync.Mutex
	t           *testing.T
	now         int64
	customers   int
	prices      []url.Values
	sessions    map[string]map[string]any
	subs        map[string]map[string]any
	charges     map[string]map[string]any
	invoices    map[string]map[string]any
	declineNext bool
	lastUpdate  url.Values
	portal      url.Values
}

func newCompanyStripe(t *testing.T) *companyStripe {
	s := &companyStripe{
		t: t, now: time.Now().Unix(), sessions: map[string]map[string]any{}, subs: map[string]map[string]any{},
		charges: map[string]map[string]any{}, invoices: map[string]map[string]any{},
	}
	installStripeTestBackend(t, s)
	return s
}

func list(items ...map[string]any) map[string]any {
	if items == nil {
		items = []map[string]any{}
	}
	return map[string]any{"object": "list", "has_more": false, "data": items}
}

func metadataFrom(form url.Values, prefix string) map[string]string {
	out := map[string]string{}
	for key, values := range form {
		if rest, ok := strings.CutPrefix(key, prefix+"["); ok {
			out[strings.TrimSuffix(rest, "]")] = values[0]
		}
	}
	return out
}

func (s *companyStripe) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = r.ParseForm()
	path := strings.TrimPrefix(r.URL.Path, "/v1/")
	id := path[strings.LastIndexByte(path, '/')+1:]
	answer := func(body map[string]any) {
		if body == nil {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","code":"resource_missing","message":"No such object"}}`))
			return
		}
		_ = json.NewEncoder(w).Encode(body)
	}
	switch {
	case path == "prices" && r.Method == http.MethodPost:
		s.prices = append(s.prices, maps.Clone(r.Form))
		product := r.Form.Get("product")
		if product == "" {
			product = "prod_enterprise"
		}
		answer(map[string]any{"id": fmt.Sprintf("price_%d", len(s.prices)), "object": "price", "product": product})
	case path == "customers":
		s.customers++
		answer(map[string]any{"id": fmt.Sprintf("cus_co_%d_%d", s.now, s.customers), "object": "customer"})
	case path == "checkout/sessions" && r.Method == http.MethodGet:
		var open []map[string]any
		for _, sess := range s.sessions {
			if sess["status"] == "open" && sess["customer"] == r.Form.Get("customer") {
				open = append(open, sess)
			}
			if pi := r.Form.Get("payment_intent"); pi != "" && sess["payment_intent"] == pi {
				open = append(open, sess)
			}
		}
		answer(list(open...))
	case path == "checkout/sessions":
		quantity, _ := strconv.Atoi(r.Form.Get("line_items[0][quantity]"))
		sessionID := fmt.Sprintf("cs_co_%d_%d", s.now, len(s.sessions)+1)
		s.sessions[sessionID] = map[string]any{
			"id": sessionID, "object": "checkout.session", "status": "open", "mode": "subscription", "payment_status": "unpaid",
			"customer": r.Form.Get("customer"), "url": "https://checkout.stripe.test/" + sessionID,
			"metadata": metadataFrom(r.Form, "metadata"),
			"_seats":   quantity, "_price": r.Form.Get("line_items[0][price]"),
			"_sub_metadata": metadataFrom(r.Form, "subscription_data[metadata]"),
		}
		answer(s.sessions[sessionID])
	case strings.HasPrefix(path, "checkout/sessions/") && strings.HasSuffix(path, "/expire"):
		sess := s.sessions[strings.Split(path, "/")[2]]
		sess["status"] = "expired"
		answer(sess)
	case strings.HasPrefix(path, "checkout/sessions/"):
		answer(s.sessions[id])
	case path == "subscriptions" && r.Method == http.MethodGet:
		var live []map[string]any
		for _, sub := range s.subs {
			if sub["customer"] == r.Form.Get("customer") && sub["status"] != "canceled" {
				live = append(live, sub)
			}
		}
		answer(list(live...))
	case strings.HasPrefix(path, "subscriptions/"):
		sub := s.subs[id]
		if r.Method == http.MethodDelete {
			sub["status"] = "canceled"
		}
		if r.Method == http.MethodPost {
			s.lastUpdate = maps.Clone(r.Form)
			if s.declineNext {
				s.declineNext = false
				w.WriteHeader(http.StatusPaymentRequired)
				_, _ = w.Write([]byte(`{"error":{"type":"card_error","code":"card_declined","message":"Your card was declined."}}`))
				return
			}
			if q := r.Form.Get("items[0][quantity]"); q != "" {
				quantity, _ := strconv.Atoi(q)
				subItem(sub)["quantity"] = quantity
			}
			if r.Form.Get("cancel_at_period_end") == "true" {
				sub["cancel_at_period_end"] = true
			}
		}
		answer(sub)
	case strings.HasPrefix(path, "charges/"):
		answer(s.charges[id])
	case strings.HasPrefix(path, "invoices/"):
		answer(s.invoices[id])
	case path == "invoice_payments":
		pi := r.Form.Get("payment[payment_intent]")
		var found []map[string]any
		for invoiceID, inv := range s.invoices {
			if inv["_payment_intent"] == pi {
				found = append(found, map[string]any{"id": "inpay_1", "object": "invoice_payment", "invoice": invoiceID})
			}
		}
		answer(list(found...))
	case path == "billing_portal/sessions":
		s.portal = maps.Clone(r.Form)
		answer(map[string]any{"id": "bps_1", "object": "billing_portal.session", "url": "https://billing.stripe.test/portal"})
	case strings.HasPrefix(path, "billing_portal/configurations"):
		answer(map[string]any{
			"id": "bpc_frozen", "object": "billing_portal.configuration", "active": true,
			"features": map[string]any{
				"subscription_update":   map[string]any{"enabled": false},
				"subscription_cancel":   map[string]any{"enabled": true, "mode": "at_period_end"},
				"payment_method_update": map[string]any{"enabled": true},
				"invoice_history":       map[string]any{"enabled": true},
			},
		})
	default:
		s.t.Errorf("unexpected Stripe call %s %s", r.Method, r.URL.Path)
		w.WriteHeader(http.StatusNotFound)
	}
}

func subItem(sub map[string]any) map[string]any {
	return sub["items"].(map[string]any)["data"].([]map[string]any)[0]
}

// pay completes a Checkout the way a card does: it opens the subscription.
func (s *companyStripe) pay(sessionID, subscriptionID, interval string, unitCents int) map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	sess := s.sessions[sessionID]
	s.subs[subscriptionID] = map[string]any{
		"id": subscriptionID, "object": "subscription", "status": "active", "customer": sess["customer"],
		"metadata": sess["_sub_metadata"], "cancel_at_period_end": false,
		"items": list(map[string]any{
			"id": "si_" + subscriptionID, "object": "subscription_item", "quantity": sess["_seats"],
			"current_period_start": s.now - 60, "current_period_end": s.now + 30*24*3600,
			"price": map[string]any{
				"id": sess["_price"], "object": "price", "unit_amount": unitCents, "currency": "usd",
				"recurring": map[string]any{"interval": interval},
			},
		}),
	}
	sess["status"], sess["payment_status"], sess["subscription"] = "complete", "paid", subscriptionID
	return sess
}

func (s *companyStripe) set(subscriptionID string, change func(map[string]any)) map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	change(s.subs[subscriptionID])
	return s.subs[subscriptionID]
}

type companyTestAuth struct {
	people map[string]*identitykit.Profile
}

func (a companyTestAuth) ProfileFromRequest(_ context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	if p := a.people[r.Header.Get("X-Person")]; p != nil {
		return p, 0, ""
	}
	return nil, http.StatusUnauthorized, "sign in required"
}

type companyTestMail struct {
	mu     sync.Mutex
	settle func()
	sent   []LifecycleMail
	to     []string
}

func (*companyTestMail) Available() bool { return true }
func (m *companyTestMail) SendNotification(_ context.Context, to string, data LifecycleMail) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sent, m.to = append(m.sent, data), append(m.to, to)
	return nil
}

// take returns the mail sent to an address and forgets all mail so far.
func (m *companyTestMail) take(to string) []LifecycleMail {
	m.settle()
	m.mu.Lock()
	defer m.mu.Unlock()
	var found []LifecycleMail
	for i, data := range m.sent {
		if m.to[i] == to {
			found = append(found, data)
		}
	}
	m.sent, m.to = nil, nil
	return found
}

type companyTestAlerts struct {
	mu   sync.Mutex
	keys []string
}

func (a *companyTestAlerts) Alert(_ context.Context, key, _, _, _ string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.keys = append(a.keys, key)
}

func (a *companyTestAlerts) has(prefix string) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, key := range a.keys {
		if strings.HasPrefix(key, prefix) {
			return true
		}
	}
	return false
}

type companyWorld struct {
	t      *testing.T
	pool   *pgxpool.Pool
	stripe *companyStripe
	plans  *CompanyPlans
	mail   *companyTestMail
	alerts *companyTestAlerts
	auth   companyTestAuth
	mux    *http.ServeMux
	tag    string
	events int
}

func newCompanyWorld(t *testing.T) *companyWorld {
	repo, pool, _ := billingIntegrationRepository(t)
	w := &companyWorld{
		t: t, pool: pool, stripe: newCompanyStripe(t), mail: &companyTestMail{}, alerts: &companyTestAlerts{},
		auth: companyTestAuth{people: map[string]*identitykit.Profile{}}, mux: http.NewServeMux(),
		tag: strconv.FormatInt(time.Now().UnixNano(), 36),
	}
	h := NewHandler(repo, w.auth, checkoutEnabledConfig())
	WithEngine(newOwnedEngine(database.NewDB(pool)))(h)
	WithLifecycleMailer(w.mail)(h)
	WithAlertSink(w.alerts)(h)
	w.plans = NewCompanyPlans(h, NewCompanyStore(database.NewDB(pool), WithCompanyProfileStore(profile.NewBillingProfileStore())))
	w.mail.settle = h.WaitNotifications
	h.Register(w.mux)
	w.plans.Register(w.mux)
	t.Cleanup(func() {
		w.plans.billing.WaitNotifications()
		ctx := context.Background()
		_, _ = pool.Exec(ctx, `delete from billing.company_accounts where name like '%' || $1`, w.tag)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in (select id from identity.users where email like '%' || $1 || '%')`, w.tag)
		_, _ = pool.Exec(ctx, `delete from identity.users where email like '%' || $1 || '%'`, w.tag)
		_, _ = pool.Exec(ctx, `update billing.seat_prices set active = false, stripe_price_id = null, stripe_product_id = null,
 unit_cents = case "interval" when 'month' then 1700 else 7900 end, min_seats = 2, price_cap_seats = 100`)
	})
	return w
}

func (w *companyWorld) email(name string) string { return name + "@" + w.tag + ".example" }

// person signs somebody up with a verified address.
func (w *companyWorld) person(name string, email ...string) *identitykit.Profile {
	w.t.Helper()
	now := time.Now()
	p := &identitykit.Profile{DisplayName: name, Email: w.email(name), EmailVerifiedAt: &now}
	if len(email) > 0 {
		p.Email = email[0]
	}
	if err := w.pool.QueryRow(context.Background(), `
insert into identity.users (display_name, email, email_verified_at) values ($1, $2, now()) returning id::text`,
		p.DisplayName, p.Email).Scan(&p.ID); err != nil {
		w.t.Fatal(err)
	}
	w.auth.people[name] = p
	return p
}

func (w *companyWorld) call(person, method, path string, body any, want int) map[string]any {
	w.t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		w.t.Fatal(err)
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(raw))
	req.Header.Set("X-Person", person)
	rec := httptest.NewRecorder()
	w.mux.ServeHTTP(rec, req)
	if rec.Code != want {
		w.t.Fatalf("%s %s as %s: status %d, want %d: %s", method, path, person, rec.Code, want, rec.Body.String())
	}
	var out map[string]any
	if rec.Body.Len() > 0 {
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			w.t.Fatalf("%s %s: %v: %s", method, path, err, rec.Body.String())
		}
	}
	return out
}

// deliver sends a signed webhook, the way Stripe does.
func (w *companyWorld) deliver(eventType string, object map[string]any) {
	w.t.Helper()
	w.events++
	payload, err := json.Marshal(map[string]any{
		"id": fmt.Sprintf("evt_%s_%d", w.tag, w.events), "object": "event", "type": eventType,
		"created": time.Now().Unix(), "data": map[string]any{"object": object},
	})
	if err != nil {
		w.t.Fatal(err)
	}
	signed := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: payload, Secret: "whsec_test"})
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", bytes.NewReader(payload))
	req.Header.Set("Stripe-Signature", signed.Header)
	rec := httptest.NewRecorder()
	w.mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		w.t.Fatalf("webhook %s: status %d: %s", eventType, rec.Code, rec.Body.String())
	}
}

// plan is what the app tells this person they have.
func (w *companyWorld) plan(person string) string {
	w.t.Helper()
	me := w.call(person, http.MethodGet, "/api/billing/me", nil, http.StatusOK)
	plan, _ := me["plan_id"].(string)
	return plan
}

func (w *companyWorld) wantPlan(person, want string) {
	w.t.Helper()
	if got := w.plan(person); got != want {
		w.t.Fatalf("%s has plan %q, want %q", person, got, want)
	}
}

// onSale publishes a $17 seat whose total stops rising at cap seats.
func (w *companyWorld) onSale(capSeats int) {
	w.t.Helper()
	w.person("staff")
	w.auth.people["staff"].AdminRole = identitykit.RoleOwner
	w.call("staff", http.MethodPut, "/api/admin/enterprise/pricing/month", map[string]any{
		"unit_cents": 1700, "min_seats": 2, "price_cap_seats": capSeats, "active": true,
	}, http.StatusOK)
}

// buy takes boss through checkout and payment for seats seats.
func (w *companyWorld) buy(boss string, seats int, subscriptionID string) {
	w.t.Helper()
	checkout := w.call(boss, http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Acme " + w.tag, "seats": seats, "interval": "month", "expected_unit_cents": 1700,
	}, http.StatusOK)
	session := w.stripe.pay(checkout["session_id"].(string), subscriptionID, "month", 1700)
	w.deliver("checkout.session.completed", session)
}

func (w *companyWorld) invite(boss string, want int, emails ...string) {
	w.t.Helper()
	w.call(boss, http.MethodPost, "/api/enterprise/company/invitations", map[string]any{"emails": emails}, want)
}

// signIn is what the auth handler does when somebody loads the app.
func (w *companyWorld) signIn(person string) bool {
	w.t.Helper()
	p := w.auth.people[person]
	seated, err := w.plans.ClaimSeat(context.Background(), p.ID, p.Email)
	if err != nil {
		w.t.Fatal(err)
	}
	return seated
}

func (w *companyWorld) company(boss string) map[string]any {
	w.t.Helper()
	page := w.call(boss, http.MethodGet, "/api/enterprise/company", nil, http.StatusOK)
	company, _ := page["company"].(map[string]any)
	return company
}

func TestCompanyBuysSeatsAndItsPeopleGetProPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("dev")
	w.person("outsider", w.tag+"@gmail.com")

	pricing := w.call("", http.MethodGet, "/api/enterprise/pricing", nil, http.StatusOK)
	if prices := pricing["prices"].([]any); len(prices) != 0 {
		t.Fatalf("unpublished seat prices are public: %v", prices)
	}
	w.call("boss", http.MethodPost, "/api/enterprise/checkout",
		map[string]any{"company_name": "Acme", "seats": 3, "interval": "month"}, http.StatusServiceUnavailable)
	w.onSale(5)
	w.call("boss", http.MethodPut, "/api/admin/enterprise/pricing/month", map[string]any{"unit_cents": 1}, http.StatusForbidden)

	// Below the minimum, at a stale price, then for real.
	w.call("boss", http.MethodPost, "/api/enterprise/checkout",
		map[string]any{"company_name": "Acme " + w.tag, "seats": 1, "interval": "month"}, http.StatusBadRequest)
	w.call("boss", http.MethodPost, "/api/enterprise/checkout",
		map[string]any{"company_name": "Acme " + w.tag, "seats": 3, "interval": "month", "expected_unit_cents": 900}, http.StatusConflict)
	w.call("boss", http.MethodPost, "/api/enterprise/checkout",
		map[string]any{"company_name": "Acme " + w.tag, "seats": 3, "interval": "month"}, http.StatusOK)
	w.wantPlan("boss", PlanFree)
	w.buy("boss", 3, "sub_"+w.tag)

	open := 0
	for _, sess := range w.stripe.sessions {
		if sess["status"] == "open" {
			open++
		}
	}
	if open != 0 {
		t.Fatalf("%d older company checkouts can still be paid", open)
	}
	w.wantPlan("boss", PlanPro)
	if mail := w.mail.take(w.email("boss")); len(mail) != 1 || !strings.Contains(mail[0].Message, "3 seats") {
		t.Fatalf("activation mail = %+v", mail)
	}

	// Invited by email, Pro by signing in.
	w.invite("boss", http.StatusOK, w.email("dev"))
	mail := w.mail.take(w.email("dev"))
	if len(mail) != 1 || !strings.Contains(mail[0].ActionURL, "/enterprise/join?token=") || mail[0].Label != "Invitation" {
		t.Fatalf("invitation mail = %+v", mail)
	}
	w.wantPlan("dev", PlanFree)
	if !w.signIn("dev") {
		t.Fatal("an invited person was not seated at sign-in")
	}
	w.wantPlan("dev", PlanPro)
	if w.signIn("outsider") {
		t.Fatal("somebody nobody invited was seated")
	}
	w.wantPlan("outsider", PlanFree)
	w.plans.billing.WaitNotifications()
	var credits int
	if err := w.pool.QueryRow(context.Background(), `
select coalesce(sum(delta), 0) from billing.meter_ledger where profile_id = $1::uuid and meter_key = $2`,
		w.auth.people["dev"].ID, entitlementkit.MeterJobApplies).Scan(&credits); err != nil {
		t.Fatal(err)
	}
	if credits <= 0 {
		t.Fatal("a seated member did not get the credits a Pro period includes")
	}

	// A member cannot manage the company, or buy Pro twice.
	w.call("dev", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 5}, http.StatusForbidden)
	page := w.call("dev", http.MethodGet, "/api/enterprise/company", nil, http.StatusOK)
	if page["company"] != nil || len(page["members"].([]any)) != 0 {
		t.Fatalf("a plain member can read the company's people and billing: %v", page)
	}
	if _, _, _, err := w.plans.billing.createPlanCheckoutSession(
		httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil), w.auth.people["dev"],
		PlanPro, IntervalMonth, "", "", "", PriceBookStandard, "", "", nil, nil,
	); !errors.Is(err, ErrCoveredByCompany) {
		t.Fatalf("personal checkout for a seated member = %v, want ErrCoveredByCompany", err)
	}
	w.call("boss", http.MethodPost, "/api/enterprise/checkout",
		map[string]any{"company_name": "Acme", "seats": 3, "interval": "month"}, http.StatusConflict)

	// Three seats: boss, dev and one open invitation.
	w.invite("boss", http.StatusOK, w.email("third"))
	w.invite("boss", http.StatusConflict, w.email("fourth"))

	// Raising the seats charges now; a declined card changes nothing.
	w.stripe.declineNext = true
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 4}, http.StatusPaymentRequired)
	if got := w.company("boss")["seats"]; got != 3.0 {
		t.Fatalf("seats after a declined card = %v, want 3", got)
	}
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 4}, http.StatusOK)
	if got := w.stripe.lastUpdate.Get("proration_behavior"); got != "always_invoice" {
		t.Fatalf("added seats are billed with %q", got)
	}
	w.invite("boss", http.StatusOK, w.email("fourth"))
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 3}, http.StatusConflict)

	// At the cap the total stops rising and people are unlimited.
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 400}, http.StatusOK)
	if got := w.stripe.lastUpdate.Get("items[0][quantity]"); got != "5" {
		t.Fatalf("400 people are billed as %s seats, want the cap of 5", got)
	}
	if company := w.company("boss"); company["unlimited"] != true || company["seats"] != 5.0 {
		t.Fatalf("company at the cap = %v", company)
	}
	many := make([]string, 0, 40)
	for i := range 40 {
		many = append(many, w.email(fmt.Sprintf("crowd%d", i)))
	}
	w.invite("boss", http.StatusOK, many...)
	w.person("crowd7")
	if !w.signIn("crowd7") {
		t.Fatal("an unlimited company refused a person")
	}
	w.wantPlan("crowd7", PlanPro)

	// Leaving gives the seat back and ends Pro.
	w.call("dev", http.MethodDelete, "/api/enterprise/company/members/"+w.auth.people["crowd7"].ID, nil, http.StatusForbidden)
	w.call("dev", http.MethodDelete, "/api/enterprise/company/members/"+w.auth.people["dev"].ID, nil, http.StatusOK)
	w.wantPlan("dev", PlanFree)
	w.call("boss", http.MethodDelete, "/api/enterprise/company/members/"+w.auth.people["boss"].ID, nil, http.StatusConflict)

	w.call("boss", http.MethodPost, "/api/enterprise/company/portal", map[string]any{}, http.StatusOK)
	if got := w.stripe.portal.Get("configuration"); got != "bpc_frozen" {
		t.Fatalf("company portal configuration = %q, want the one that cannot switch plans", got)
	}

	// Stripe ends the plan: everybody loses Pro, and buying again restores it.
	w.mail.take("")
	ended := w.stripe.set("sub_"+w.tag, func(sub map[string]any) { sub["status"] = "canceled" })
	w.deliver("customer.subscription.deleted", ended)
	w.wantPlan("boss", PlanFree)
	w.wantPlan("crowd7", PlanFree)
	if mail := w.mail.take(w.email("boss")); len(mail) != 1 || !strings.Contains(mail[0].Title, "ended") {
		t.Fatalf("plan ended mail = %+v", mail)
	}
	w.buy("boss", 3, "sub_again_"+w.tag)
	w.wantPlan("crowd7", PlanPro)
}

func TestCompanyPaymentFailureRefundAndDisputePostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("dev")
	w.onSale(100)
	sub := "sub_" + w.tag
	w.buy("boss", 3, sub)
	w.invite("boss", http.StatusOK, w.email("dev"))
	w.signIn("dev")
	w.mail.take("")

	customer := w.company("boss")
	if customer["access_until"] == nil {
		t.Fatal("a paid company gives no access")
	}
	invoice := func(id, reason, paymentIntent string) map[string]any {
		inv := map[string]any{
			"id": id, "object": "invoice", "status": "open", "customer": w.stripe.subs[sub]["customer"],
			"amount_due": 5100, "currency": "usd", "billing_reason": reason, "_payment_intent": paymentIntent,
			"parent": map[string]any{"type": "subscription_details", "subscription_details": map[string]any{"subscription": sub}},
		}
		w.stripe.invoices[id] = inv
		return inv
	}

	// A failed renewal keeps Pro for a grace period and tells the managers.
	w.stripe.set(sub, func(s map[string]any) { s["status"] = "past_due" })
	w.deliver("invoice.payment_failed", invoice("in_fail", "subscription_cycle", "pi_fail"))
	w.wantPlan("dev", PlanPro)
	if mail := w.mail.take(w.email("boss")); len(mail) != 1 || mail[0].Tone != "warning" {
		t.Fatalf("payment failure mail = %+v", mail)
	}
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 9}, http.StatusConflict)
	if _, err := w.pool.Exec(context.Background(), `
update billing.company_accounts set past_due_since = now() - interval '15 days' where stripe_subscription_id = $1`, sub); err != nil {
		t.Fatal(err)
	}
	w.deliver("customer.subscription.updated", w.stripe.subs[sub])
	w.wantPlan("dev", PlanFree)
	w.deliver("customer.subscription.updated", w.stripe.set(sub, func(s map[string]any) { s["status"] = "active" }))
	w.wantPlan("dev", PlanPro)

	// Refunding a mid-period top-up is not refunding the period.
	charge := func(id, paymentIntent string) map[string]any {
		ch := map[string]any{
			"id": id, "object": "charge", "customer": w.stripe.subs[sub]["customer"], "payment_intent": paymentIntent,
			"amount": 5100, "amount_refunded": 5100, "refunded": true, "created": w.stripe.now, "currency": "usd",
		}
		w.stripe.charges[id] = ch
		return ch
	}
	invoice("in_topup", "subscription_update", "pi_topup")
	w.deliver("charge.refunded", charge("ch_topup", "pi_topup"))
	w.wantPlan("dev", PlanPro)

	// Refunding the period ends it, and a later sync does not bring it back.
	invoice("in_cycle", "subscription_cycle", "pi_cycle")
	w.deliver("charge.refunded", charge("ch_cycle", "pi_cycle"))
	w.wantPlan("dev", PlanFree)
	w.deliver("customer.subscription.updated", w.stripe.subs[sub])
	w.wantPlan("dev", PlanFree)
	w.deliver("customer.subscription.updated", w.stripe.set(sub, func(s map[string]any) {
		subItem(s)["current_period_end"] = w.stripe.now + 60*24*3600
	}))
	w.wantPlan("dev", PlanPro)

	// A dispute stops the subscription at Stripe.
	w.deliver("charge.dispute.created", map[string]any{
		"id": "dp_1", "object": "dispute", "charge": "ch_cycle", "amount": 5100, "currency": "usd", "reason": "fraudulent",
	})
	if got := w.stripe.subs[sub]["status"]; got != "canceled" {
		t.Fatalf("disputed company subscription is %v at Stripe", got)
	}
	w.wantPlan("dev", PlanFree)
}

func TestCompanyJoinPathsPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("dev")
	w.person("other", w.tag+".other@gmail.com")
	w.onSale(100)
	w.buy("boss", 3, "sub_"+w.tag)

	// Only the manager's own verified work domain can be opened.
	w.call("boss", http.MethodPatch, "/api/enterprise/company", map[string]any{"auto_join_domain": "google.com"}, http.StatusBadRequest)
	w.call("boss", http.MethodPatch, "/api/enterprise/company", map[string]any{"auto_join_domain": w.tag + ".example"}, http.StatusOK)
	if !w.signIn("dev") || w.signIn("other") {
		t.Fatal("joining by email domain let the wrong people in")
	}
	w.wantPlan("dev", PlanPro)

	// Someone removed stays out until they are invited again.
	dev := w.auth.people["dev"].ID
	w.call("boss", http.MethodDelete, "/api/enterprise/company/members/"+dev, nil, http.StatusOK)
	if w.signIn("dev") {
		t.Fatal("a removed person rejoined through the email domain")
	}
	w.mail.take("")
	w.invite("boss", http.StatusOK, w.email("dev"))
	if !w.signIn("dev") {
		t.Fatal("an invitation did not bring a removed person back")
	}

	// The emailed link works for an account with another address, once.
	w.mail.take("")
	w.invite("boss", http.StatusOK, w.email("contractor"))
	link, err := url.Parse(w.mail.take(w.email("contractor"))[0].ActionURL)
	if err != nil {
		t.Fatal(err)
	}
	token := map[string]any{"token": link.Query().Get("token")}
	if got := w.call("", http.MethodPost, "/api/enterprise/invitations/preview", token, http.StatusOK); got["company_name"] != "Acme "+w.tag {
		t.Fatalf("invitation preview = %v", got)
	}
	w.call("", http.MethodPost, "/api/enterprise/invitations/accept", token, http.StatusUnauthorized)
	w.call("other", http.MethodPost, "/api/enterprise/invitations/accept", token, http.StatusOK)
	w.wantPlan("other", PlanPro)
	w.call("boss", http.MethodPost, "/api/enterprise/invitations/accept", token, http.StatusNotFound)

	// All three seats are taken. A seat can move without anyone leaving.
	w.person("late")
	if w.signIn("late") {
		t.Fatal("a full company seated somebody")
	}
	w.call("boss", http.MethodPatch, "/api/enterprise/company/members/"+dev, map[string]any{"has_seat": false}, http.StatusOK)
	w.wantPlan("dev", PlanFree)
	if !w.signIn("late") {
		t.Fatal("a freed seat was not given out")
	}
	w.call("boss", http.MethodPatch, "/api/enterprise/company/members/"+dev, map[string]any{"has_seat": true}, http.StatusConflict)

	// Handing the company over, then closing the old owner's account.
	w.call("boss", http.MethodPatch, "/api/enterprise/company/members/"+dev, map[string]any{"role": "admin"}, http.StatusOK)
	w.call("dev", http.MethodPatch, "/api/enterprise/company/members/"+dev, map[string]any{"role": "owner"}, http.StatusForbidden)
	if _, err := w.plans.billing.CancelForAccountClosure(context.Background(), w.auth.people["boss"].ID); err != nil {
		t.Fatal(err)
	}
	if page := w.call("dev", http.MethodGet, "/api/enterprise/company", nil, http.StatusOK); page["role"] != companyOwner {
		t.Fatalf("after the owner left the admin is %v", page["role"])
	}
	if w.stripe.subs["sub_"+w.tag]["status"] != "active" {
		t.Fatal("handing a company over ended its plan")
	}
}

func TestCompanyWithNobodyLeftStopsBillingPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("dev")
	w.onSale(100)
	sub := "sub_" + w.tag
	w.buy("boss", 3, sub)
	w.invite("boss", http.StatusOK, w.email("dev"))
	w.signIn("dev")
	if _, err := w.plans.billing.CancelForAccountClosure(context.Background(), w.auth.people["boss"].ID); err != nil {
		t.Fatal(err)
	}
	if w.stripe.subs[sub]["cancel_at_period_end"] != true || !w.alerts.has("billing.company_ownerless.") {
		t.Fatal("a company without an admin keeps renewing unnoticed")
	}
	w.wantPlan("dev", PlanPro)
	w.call("boss", http.MethodDelete, "/api/enterprise/company/members/"+w.auth.people["dev"].ID, nil, http.StatusOK)
	if _, err := w.plans.billing.CancelForAccountClosure(context.Background(), w.auth.people["boss"].ID); err != nil {
		t.Fatal(err)
	}
	if got := w.stripe.subs[sub]["status"]; got != "canceled" {
		t.Fatalf("a company with nobody left is still %v", got)
	}
}

func TestInvoicedCompanyPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.onSale(100)
	w.person("cto")
	ends := time.Now().AddDate(1, 0, 0).UTC().Format(time.RFC3339)
	w.call("staff", http.MethodPost, "/api/admin/enterprise/companies", map[string]any{
		"name": "Globex " + w.tag, "owner_email": w.email("cto"), "seats": 2, "ends_at": ends,
	}, http.StatusCreated)
	if !w.signIn("cto") {
		t.Fatal("the owner of an invoiced company was not seated")
	}
	w.wantPlan("cto", PlanPro)
	if page := w.call("cto", http.MethodGet, "/api/enterprise/company", nil, http.StatusOK); page["role"] != companyOwner {
		t.Fatalf("role = %v, want owner", page["role"])
	}
	w.call("cto", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 50}, http.StatusConflict)
	w.invite("cto", http.StatusOK, w.email("one"))
	w.invite("cto", http.StatusConflict, w.email("two"))

	companies := w.call("staff", http.MethodGet, "/api/admin/enterprise/companies", nil, http.StatusOK)["companies"].([]any)
	id := ""
	for _, item := range companies {
		if company := item.(map[string]any); company["name"] == "Globex "+w.tag {
			id = company["id"].(string)
		}
	}
	w.call("staff", http.MethodPatch, "/api/admin/enterprise/companies/"+id, map[string]any{"unlimited": true, "ends_at": ends}, http.StatusOK)
	w.invite("cto", http.StatusOK, w.email("two"), w.email("three"))
	w.call("staff", http.MethodPatch, "/api/admin/enterprise/companies/"+id,
		map[string]any{"unlimited": true, "ends_at": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)}, http.StatusOK)
	w.wantPlan("cto", PlanFree)
}

// Two checkouts paid for the same company must not silently bill it twice.
func TestCompanyDuplicateSubscriptionAlertsPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.onSale(100)
	w.buy("boss", 3, "sub_"+w.tag)
	first := w.company("boss")
	var session map[string]any
	for _, sess := range w.stripe.sessions {
		session = maps.Clone(sess)
	}
	session["id"], session["status"] = "cs_dup_"+w.tag, "open"
	w.stripe.sessions["cs_dup_"+w.tag] = session
	w.deliver("checkout.session.completed", w.stripe.pay("cs_dup_"+w.tag, "sub_dup_"+w.tag, "month", 1700))
	if !w.alerts.has("billing.company_duplicate.") {
		t.Fatal("a second paid subscription raised no alert")
	}
	if again := w.company("boss"); again["id"] != first["id"] || again["status"] != "active" {
		t.Fatalf("company after a duplicate = %v", again)
	}
}
