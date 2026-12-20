package billing

import (
	"context"
	"net/http"
	"net/url"
	"testing"
	"time"
)

func (w *companyWorld) suspend(person string) {
	w.t.Helper()
	if _, err := w.pool.Exec(context.Background(), `update public.profiles set suspended_at = now() where id = $1::uuid`,
		w.auth.people[person].ID); err != nil {
		w.t.Fatal(err)
	}
	if _, err := w.plans.billing.CancelForAccountSuspension(context.Background(), w.auth.people[person].ID); err != nil {
		w.t.Fatal(err)
	}
}

func (w *companyWorld) end(subscriptionID string) {
	w.t.Helper()
	w.deliver("customer.subscription.deleted", w.stripe.set(subscriptionID, func(sub map[string]any) { sub["status"] = "canceled" }))
}

func TestCompanyRebuysWithSeatsForEveryonePostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("dev")
	w.person("qa")
	w.person("late")
	w.onSale(100)
	w.buy("boss", 3, "sub_"+w.tag)
	w.invite("boss", http.StatusOK, w.email("dev"), w.email("qa"))
	w.signIn("dev")
	w.signIn("qa")
	w.end("sub_" + w.tag)
	w.wantPlan("dev", PlanFree)

	// Nobody joins a company that pays for nothing.
	w.invite("boss", http.StatusConflict, w.email("late"))
	w.call("boss", http.MethodPatch, "/api/enterprise/company", map[string]any{"name": "Acme Two " + w.tag}, http.StatusOK)

	// Two seats would turn Pro on for three people.
	w.call("boss", http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Acme " + w.tag, "seats": 2, "interval": "month",
	}, http.StatusConflict)
	w.call("boss", http.MethodPatch, "/api/enterprise/company/members/"+w.auth.people["qa"].ID,
		map[string]any{"has_seat": true}, http.StatusOK)
	w.buy("boss", 3, "sub_again_"+w.tag)
	w.wantPlan("dev", PlanPro)
	w.wantPlan("qa", PlanPro)
	w.call("boss", http.MethodPost, "/api/enterprise/company/seats", map[string]any{"seats": 1}, http.StatusBadRequest)
}

func TestCompanyCheckoutWaitsForAPaymentInFlightPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("founder")
	w.onSale(100)

	// Paid in one tab; the webhook has not landed when the second tab asks.
	first := w.call("boss", http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Acme " + w.tag, "seats": 3, "interval": "month",
	}, http.StatusOK)
	w.stripe.pay(first["session_id"].(string), "sub_"+w.tag, "month", 1700)
	w.call("boss", http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Acme " + w.tag, "seats": 3, "interval": "month",
	}, http.StatusConflict)
	if company := w.company("boss"); company["status"] != "active" || company["active"] != true {
		t.Fatalf("a paid plan was not picked up from Stripe: %v", company)
	}
	w.wantPlan("boss", PlanPro)

	// Deleting a draft that was just paid for keeps the company and its plan.
	opened := w.call("founder", http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Initech " + w.tag, "seats": 2, "interval": "month",
	}, http.StatusOK)
	w.stripe.pay(opened["session_id"].(string), "sub_founder_"+w.tag, "month", 1700)
	w.call("founder", http.MethodDelete, "/api/enterprise/company", nil, http.StatusConflict)
	w.wantPlan("founder", PlanPro)
}

func TestCompanyWhoseManagersAreSuspendedStopsBillingPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("admin")
	w.person("dev")
	w.onSale(100)
	sub := "sub_" + w.tag
	w.buy("boss", 5, sub)
	w.invite("boss", http.StatusOK, w.email("admin"), w.email("dev"))
	w.signIn("admin")
	w.signIn("dev")
	w.call("boss", http.MethodPatch, "/api/enterprise/company/members/"+w.auth.people["admin"].ID,
		map[string]any{"role": "admin"}, http.StatusOK)

	w.suspend("boss")
	if w.stripe.subs[sub]["cancel_at_period_end"] == true {
		t.Fatal("a company with an admin left stopped renewing")
	}
	w.suspend("admin")
	if w.stripe.subs[sub]["cancel_at_period_end"] != true || !w.alerts.has("billing.company_ownerless.") {
		t.Fatal("a company nobody can sign in to run keeps renewing")
	}
	w.wantPlan("dev", PlanPro)
}

func TestCompanyDisputeOfATopUpOnlyAlertsPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.onSale(100)
	sub := "sub_" + w.tag
	w.buy("boss", 3, sub)
	customer := w.stripe.subs[sub]["customer"]
	w.stripe.invoices["in_topup"] = map[string]any{
		"id": "in_topup", "object": "invoice", "status": "paid", "customer": customer, "billing_reason": "subscription_update",
		"_payment_intent": "pi_topup",
		"parent":          map[string]any{"type": "subscription_details", "subscription_details": map[string]any{"subscription": sub}},
	}
	w.stripe.charges["ch_topup"] = map[string]any{
		"id": "ch_topup", "object": "charge", "customer": customer, "payment_intent": "pi_topup",
		"amount": 1700, "created": w.stripe.now, "currency": "usd",
	}
	w.deliver("charge.dispute.created", map[string]any{
		"id": "dp_topup", "object": "dispute", "charge": "ch_topup", "amount": 1700, "currency": "usd", "reason": "general",
	})
	if w.stripe.subs[sub]["status"] != "active" || !w.alerts.has("billing.dispute") {
		t.Fatalf("a disputed top-up: subscription %v, alerts %v", w.stripe.subs[sub]["status"], w.alerts.keys)
	}
	w.wantPlan("boss", PlanPro)
}

func TestCompanyOwnerMovesOnAfterThePlanEndsPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.person("boss")
	w.person("other")
	w.onSale(100)
	w.buy("boss", 2, "sub_"+w.tag)
	w.call("boss", http.MethodPatch, "/api/enterprise/company", map[string]any{"auto_join_domain": w.tag + ".example"}, http.StatusOK)
	bossID := w.auth.people["boss"].ID
	w.call("boss", http.MethodDelete, "/api/enterprise/company/members/"+bossID, nil, http.StatusConflict)
	w.end("sub_" + w.tag)
	w.call("boss", http.MethodDelete, "/api/enterprise/company/members/"+bossID, nil, http.StatusOK)

	// The ended company gives up its email domain to the one that pays now.
	w.call("other", http.MethodPost, "/api/enterprise/checkout", map[string]any{
		"company_name": "Globex " + w.tag, "seats": 3, "interval": "month",
	}, http.StatusOK)
	var session string
	for id, sess := range w.stripe.sessions {
		if sess["status"] == "open" {
			session = id
		}
	}
	w.deliver("checkout.session.completed", w.stripe.pay(session, "sub_globex_"+w.tag, "month", 1700))
	w.call("other", http.MethodPatch, "/api/enterprise/company", map[string]any{"auto_join_domain": w.tag + ".example"}, http.StatusOK)
	if !w.signIn("boss") {
		t.Fatal("the owner of an ended company could not join another")
	}
	w.wantPlan("boss", PlanPro)
}

func TestStaffGivesACompanyAnOwnerPostgres(t *testing.T) {
	w := newCompanyWorld(t)
	w.onSale(100)
	w.person("cto")
	ends := time.Now().AddDate(1, 0, 0).UTC().Format(time.RFC3339)
	added := w.call("staff", http.MethodPost, "/api/admin/enterprise/companies", map[string]any{
		"name": "Globex " + w.tag, "owner_email": w.email("typo"), "seats": 3, "ends_at": ends,
	}, http.StatusCreated)
	id := added["id"].(string)
	w.mail.take("")
	w.call("staff", http.MethodPost, "/api/admin/enterprise/companies/"+id+"/owner",
		map[string]any{"owner_email": w.email("cto")}, http.StatusOK)
	mail := w.mail.take(w.email("cto"))
	if len(mail) != 1 {
		t.Fatalf("owner invitation mail = %+v", mail)
	}
	link, err := url.Parse(mail[0].ActionURL)
	if err != nil {
		t.Fatal(err)
	}
	w.call("cto", http.MethodPost, "/api/enterprise/invitations/accept",
		map[string]any{"token": link.Query().Get("token")}, http.StatusOK)
	if page := w.call("cto", http.MethodGet, "/api/enterprise/company", nil, http.StatusOK); page["role"] != companyOwner {
		t.Fatalf("role = %v, want owner", page["role"])
	}
	companies := w.call("staff", http.MethodGet, "/api/admin/enterprise/companies", nil, http.StatusOK)["companies"].([]any)
	for _, item := range companies {
		if company := item.(map[string]any); company["id"] == id && (company["has_owner"] != true || company["seats_used"] != 1.0) {
			t.Fatalf("company after its owner joined = %v", company)
		}
	}
	w.call("staff", http.MethodPost, "/api/admin/enterprise/companies/"+id+"/owner",
		map[string]any{"owner_email": w.email("someone")}, http.StatusConflict)
}
