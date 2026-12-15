package billing

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeTrialStripe is one subscription behind Stripe's HTTP surface: enough to
// read it and to record what an update asked for.
type fakeTrialStripe struct {
	mu       sync.Mutex
	status   string
	trialEnd int64
	metadata map[string]string
	updates  []fakeTrialUpdate
}

type fakeTrialUpdate struct {
	trialEnd       int64
	proration      string
	idempotencyKey string
	ref            string
}

func (f *fakeTrialStripe) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if !strings.HasPrefix(r.URL.Path, "/v1/subscriptions/sub_1") {
		http.Error(w, `{"error":{"message":"unexpected path"}}`, http.StatusNotFound)
		return
	}
	if r.Method == http.MethodPost {
		_ = r.ParseForm()
		end, _ := strconv.ParseInt(r.PostForm.Get("trial_end"), 10, 64)
		update := fakeTrialUpdate{
			trialEnd:       end,
			proration:      r.PostForm.Get("proration_behavior"),
			idempotencyKey: r.Header.Get("Idempotency-Key"),
			ref:            r.PostForm.Get("metadata[" + trialExtensionRefKey + "]"),
		}
		f.updates = append(f.updates, update)
		f.trialEnd = end
		if update.ref != "" {
			f.metadata[trialExtensionRefKey] = update.ref
		}
	}
	_ = json.NewEncoder(w).Encode(map[string]any{
		"id": "sub_1", "object": "subscription", "status": f.status,
		"trial_end": f.trialEnd, "metadata": f.metadata,
	})
}

func trialExtendFixture(t *testing.T, status string, trialEnd time.Time) (*fakeTrialStripe, *http.ServeMux) {
	t.Helper()
	fake := &fakeTrialStripe{status: status, metadata: map[string]string{}}
	if !trialEnd.IsZero() {
		fake.trialEnd = trialEnd.Unix()
	}
	installStripeTestBackend(t, fake)
	_, mux := supportOpsHandler(t, billingManagerProfile(),
		&BillingState{ProfileID: "target-1", StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1"})
	return fake, mux
}

func postTrial(mux *http.ServeMux, key string, days int) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/billing/admin/trial/target-1",
		strings.NewReader(fmt.Sprintf(`{"days":%d}`, days)))
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

// Setting trial_end on a subscription that is already paying starts a new trial:
// it pauses the charge and moves the renewal date. That is not what an "extend
// trial" button means, so every status but trialing is refused before Stripe is
// asked to change anything.
func TestTrialExtensionRefusesASubscriptionThatIsNotTrialing(t *testing.T) {
	for _, status := range []string{"active", "past_due", "canceled", "unpaid", "incomplete", "paused"} {
		t.Run(status, func(t *testing.T) {
			fake, mux := trialExtendFixture(t, status, time.Time{})
			rec := postTrial(mux, "intent-1", 7)
			if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "not trialing") ||
				!strings.Contains(rec.Body.String(), status) {
				t.Fatalf("status = %d body = %s, want a 409 naming the %s subscription", rec.Code, rec.Body.String(), status)
			}
			if len(fake.updates) != 0 {
				t.Fatalf("stripe was asked to change a %s subscription: %+v", status, fake.updates)
			}
		})
	}
}

// A lost response followed by a second confirm is one extension. The retry is
// recognised from the ref the first attempt left on the subscription, because
// Stripe's own replay cannot help: the retry would ask for a later trial end.
func TestTrialExtensionAppliesOncePerIdempotencyKey(t *testing.T) {
	start := time.Now().UTC().Add(48 * time.Hour).Truncate(time.Second)
	fake, mux := trialExtendFixture(t, "trialing", start)

	first := postTrial(mux, "intent-1", 7)
	if first.Code != http.StatusOK {
		t.Fatalf("first extension = %d %s", first.Code, first.Body.String())
	}
	want := start.AddDate(0, 0, 7).Unix()
	if len(fake.updates) != 1 || fake.updates[0].trialEnd != want {
		t.Fatalf("updates = %+v, want one moving the trial end to %d", fake.updates, want)
	}
	sent := fake.updates[0]
	if sent.proration != "none" {
		t.Errorf("proration_behavior = %q, want none", sent.proration)
	}
	if !strings.HasPrefix(sent.idempotencyKey, "trial-extend:") || sent.idempotencyKey != sent.ref {
		t.Errorf("stripe key %q and stored ref %q must be the same derived value", sent.idempotencyKey, sent.ref)
	}
	if strings.Contains(sent.idempotencyKey, "intent-1") {
		t.Errorf("the client key was forwarded verbatim: %q", sent.idempotencyKey)
	}

	retry := postTrial(mux, "intent-1", 7)
	if retry.Code != http.StatusOK || !strings.Contains(retry.Body.String(), `"replayed":true`) {
		t.Fatalf("retry = %d %s, want the first result replayed", retry.Code, retry.Body.String())
	}
	if len(fake.updates) != 1 {
		t.Fatalf("retry reached stripe again: %+v", fake.updates)
	}
	var replayed struct {
		TrialEnd time.Time `json:"trial_end"`
	}
	if err := json.Unmarshal(retry.Body.Bytes(), &replayed); err != nil || replayed.TrialEnd.Unix() != want {
		t.Errorf("replayed trial_end = %v (%v), want %d", replayed.TrialEnd, err, want)
	}

	// A new intent — another dialog, or other terms under the same key — is a
	// second extension on top of the first.
	if rec := postTrial(mux, "intent-2", 7); rec.Code != http.StatusOK {
		t.Fatalf("second intent = %d %s", rec.Code, rec.Body.String())
	}
	if rec := postTrial(mux, "intent-2", 3); rec.Code != http.StatusOK {
		t.Fatalf("same key, different days = %d %s", rec.Code, rec.Body.String())
	}
	if len(fake.updates) != 3 || fake.updates[2].trialEnd != start.AddDate(0, 0, 17).Unix() {
		t.Fatalf("updates = %+v, want three stacking to +17 days", fake.updates)
	}
	if fake.updates[1].idempotencyKey == fake.updates[2].idempotencyKey {
		t.Error("one client key reused for a different number of days produced the same stripe key")
	}
}

func TestTrialExtensionRefIsBoundToSubscriptionAndDays(t *testing.T) {
	request := func(key string) *http.Request {
		r := httptest.NewRequest(http.MethodPost, "/api/billing/admin/trial/target-1", nil)
		if key != "" {
			r.Header.Set("Idempotency-Key", key)
		}
		return r
	}
	base := trialExtensionRef(request("k"), "sub_1", 7)
	if base == "" || base != trialExtensionRef(request(" k "), "sub_1", 7) {
		t.Fatalf("ref is not stable for one intent: %q", base)
	}
	for name, other := range map[string]string{
		"key":          trialExtensionRef(request("k2"), "sub_1", 7),
		"subscription": trialExtensionRef(request("k"), "sub_2", 7),
		"days":         trialExtensionRef(request("k"), "sub_1", 8),
	} {
		if other == base {
			t.Errorf("a different %s produced the same ref", name)
		}
	}
	if keyless := trialExtensionRef(request(""), "sub_1", 7); keyless != "" {
		t.Errorf("keyless ref = %q, want none", keyless)
	}
}
