package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type billingAdminAuth struct{}

func (billingAdminAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{IsAdmin: true, AdminRole: "owner"}, 0, ""
}

func (billingAdminAuth) StartImpersonation(context.Context, string) error { return nil }

// Without a CreditsAdjuster (a deployment that owns no credit ledger) an
// authorized billing admin gets 503, not a 500 from a nil dereference and not a
// 404 that would suggest the route vanished. internal/app/service.go wires the
// entitlement engine, so this is the degenerate case, not production.
func TestCreditRoutesReportUnavailableWithoutAdjuster(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, nil, billingAdminAuth{}).Register(mux)

	const id = "00000000-0000-0000-0000-000000000001"
	for _, probe := range []struct {
		method string
		body   string
	}{
		{http.MethodGet, ""},
		{http.MethodPost, `{"delta":5,"reason":"test"}`},
	} {
		t.Run(probe.method, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(probe.method,
				"/api/admin/users/"+id+"/credits", strings.NewReader(probe.body))
			mux.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d, want 503; body = %s", recorder.Code, recorder.Body.String())
			}
			if !strings.Contains(recorder.Body.String(), "credits unavailable") {
				t.Fatalf("body = %s, want the credits-unavailable reason", recorder.Body.String())
			}
		})
	}
}

const creditLearnerID = "00000000-0000-4000-8000-000000000007"

type fakeCreditsAdjuster struct {
	balance int
	delta   int
	refID   string
	refIDs  []string
}

func (f *fakeCreditsAdjuster) GetCreditBalance(context.Context, string, int) (int, error) {
	return f.balance, nil
}

func (f *fakeCreditsAdjuster) AdjustCredits(
	_ context.Context,
	_ string,
	delta int,
	_, refID string,
	_ int,
) (int, bool, error) {
	f.delta = delta
	f.refID = refID
	f.refIDs = append(f.refIDs, refID)
	f.balance += delta
	return f.balance, true, nil
}

// With an adjuster wired (production passes the entitlement engine) the admin
// credits sheet reads and moves the balance instead of reporting it unavailable.
// No profile repository is wired, so the initial-grant lookup is skipped.
func TestCreditRoutesUseTheWiredAdjuster(t *testing.T) {
	t.Parallel()
	credits := &fakeCreditsAdjuster{balance: 7}
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, credits, billingAdminAuth{}).Register(mux)

	get := httptest.NewRecorder()
	mux.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+creditLearnerID+"/credits", nil))
	if get.Code != http.StatusOK {
		t.Fatalf("get status = %d, want 200; body = %s", get.Code, get.Body.String())
	}
	if !strings.Contains(get.Body.String(), `"balance":7`) {
		t.Fatalf("get body = %s, want the wired balance", get.Body.String())
	}

	post := httptest.NewRecorder()
	postRequest := httptest.NewRequest(http.MethodPost,
		"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5,"reason":"comp"}`))
	postRequest.Header.Set("X-Request-ID", "credit-request-one")
	mux.ServeHTTP(post, postRequest)
	if post.Code != http.StatusOK {
		t.Fatalf("post status = %d, want 200; body = %s", post.Code, post.Body.String())
	}
	if credits.delta != 5 || !strings.HasPrefix(credits.refID, "admin") {
		t.Fatalf("adjust delta = %d, ref = %q", credits.delta, credits.refID)
	}

	second := httptest.NewRecorder()
	secondRequest := httptest.NewRequest(http.MethodPost,
		"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5,"reason":"comp"}`))
	secondRequest.Header.Set("X-Request-ID", "credit-request-two")
	mux.ServeHTTP(second, secondRequest)
	if second.Code != http.StatusOK || len(credits.refIDs) != 2 || credits.refIDs[0] == credits.refIDs[1] {
		t.Fatalf("second status=%d refs=%v", second.Code, credits.refIDs)
	}

	// A caller-chosen Idempotency-Key names one intent: a retry carries the same
	// operation ref, whatever X-Request-ID the logger stamped on each request.
	for _, requestID := range []string{"retry-one", "retry-two"} {
		retry := httptest.NewRecorder()
		retryRequest := httptest.NewRequest(http.MethodPost,
			"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5,"reason":"comp"}`))
		retryRequest.Header.Set("Idempotency-Key", "operator-intent-1")
		retryRequest.Header.Set("X-Request-ID", requestID)
		mux.ServeHTTP(retry, retryRequest)
		if retry.Code != http.StatusOK {
			t.Fatalf("retry status = %d, want 200; body = %s", retry.Code, retry.Body.String())
		}
	}
	if len(credits.refIDs) != 4 || credits.refIDs[2] != credits.refIDs[3] {
		t.Fatalf("same Idempotency-Key produced different refs: %v", credits.refIDs)
	}

	missingReason := httptest.NewRecorder()
	mux.ServeHTTP(missingReason, httptest.NewRequest(http.MethodPost,
		"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5}`)))
	if missingReason.Code != http.StatusBadRequest {
		t.Fatalf("missing reason status=%d body=%s", missingReason.Code, missingReason.Body.String())
	}
}

// The reason limit is 500 characters, as the error says — not 500 bytes, which
// refused a 300-character reason written in a non-Latin script.
func TestCreditReasonLimitCountsCharacters(t *testing.T) {
	t.Parallel()
	credits := &fakeCreditsAdjuster{balance: 7}
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, credits, billingAdminAuth{}).Register(mux)
	post := func(reason string) int {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost,
			"/api/admin/users/"+creditLearnerID+"/credits",
			strings.NewReader(`{"delta":1,"reason":"`+reason+`"}`)))
		return recorder.Code
	}
	if code := post(strings.Repeat("ع", 300)); code != http.StatusOK {
		t.Fatalf("300-character reason status=%d, want 200", code)
	}
	if code := post(strings.Repeat("ع", 501)); code != http.StatusBadRequest {
		t.Fatalf("501-character reason status=%d, want 400", code)
	}
}

// An unbounded delta overflowed the balance (500), and a non-UUID id reached
// the ledger; both are refused before any write.
func TestCreditAdjustmentRefusesOutOfRangeInput(t *testing.T) {
	t.Parallel()
	credits := &fakeCreditsAdjuster{balance: 7}
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, credits, billingAdminAuth{}).Register(mux)
	for _, tc := range []struct{ id, body string }{
		{creditLearnerID, `{"delta":9000000000000000000,"reason":"typo"}`},
		{creditLearnerID, `{"delta":-100001,"reason":"typo"}`},
		{"learner-1", `{"delta":5,"reason":"comp"}`},
	} {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost,
			"/api/admin/users/"+tc.id+"/credits", strings.NewReader(tc.body)))
		if recorder.Code != http.StatusBadRequest {
			t.Fatalf("%s %s status=%d, want 400", tc.id, tc.body, recorder.Code)
		}
	}
	if credits.delta != 0 {
		t.Fatalf("a refused adjustment reached the ledger: delta=%d", credits.delta)
	}
}

type grantingCreditsAdjuster struct {
	fakeCreditsAdjuster
	calls []string
}

func (g *grantingCreditsAdjuster) GrantMonthlyCredits(_ context.Context, _ string, _ int, periodRef string) (bool, error) {
	g.calls = append(g.calls, "grant:"+periodRef)
	return false, nil
}

func (g *grantingCreditsAdjuster) GetCreditBalance(ctx context.Context, id string, initial int) (int, error) {
	g.calls = append(g.calls, "get")
	return g.fakeCreditsAdjuster.GetCreditBalance(ctx, id, initial)
}

// The Jobs ledger grants a month's credits through a ledger row. The admin
// sheet seeding a fresh balance at the allotment without that row let the
// member's next Jobs visit grant the same month again, doubling it.
func TestCreditRoutesGrantTheMonthBeforeSeeding(t *testing.T) {
	t.Parallel()
	credits := &grantingCreditsAdjuster{fakeCreditsAdjuster: fakeCreditsAdjuster{balance: 7}}
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), nil, nil, credits, billingAdminAuth{}).Register(mux)

	get := httptest.NewRecorder()
	mux.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+creditLearnerID+"/credits", nil))
	if get.Code != http.StatusOK {
		t.Fatalf("get status = %d; body = %s", get.Code, get.Body.String())
	}
	if len(credits.calls) != 2 || !strings.HasPrefix(credits.calls[0], "grant:calendar:") || credits.calls[1] != "get" {
		t.Fatalf("calls = %v, want the monthly grant before the balance read", credits.calls)
	}

	post := httptest.NewRecorder()
	mux.ServeHTTP(post, httptest.NewRequest(http.MethodPost,
		"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5,"reason":"comp"}`)))
	if post.Code != http.StatusOK || len(credits.calls) != 3 || !strings.HasPrefix(credits.calls[2], "grant:") {
		t.Fatalf("post status = %d calls = %v, want a monthly grant before the adjustment", post.Code, credits.calls)
	}
}

// A failed profile lookup used to read as a zero allotment: the sheet then
// granted the month (and seeded the balance) at 0. It now answers 500 and
// touches nothing.
func TestCreditRoutesRefuseWhenTheProfileLookupFails(t *testing.T) {
	t.Parallel()
	credits := &grantingCreditsAdjuster{fakeCreditsAdjuster: fakeCreditsAdjuster{balance: 7}}
	profiles := profile.NewRepository(database.NewDB(closedMetricsPool(t)), nil)
	mux := http.NewServeMux()
	NewHandler(closedTestDB(), profiles, nil, credits, billingAdminAuth{}).Register(mux)

	get := httptest.NewRecorder()
	mux.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+creditLearnerID+"/credits", nil))
	post := httptest.NewRecorder()
	mux.ServeHTTP(post, httptest.NewRequest(http.MethodPost,
		"/api/admin/users/"+creditLearnerID+"/credits", strings.NewReader(`{"delta":5,"reason":"comp"}`)))
	if get.Code != http.StatusInternalServerError || post.Code != http.StatusInternalServerError {
		t.Fatalf("get status = %d, post status = %d, want 500 for both", get.Code, post.Code)
	}
	if len(credits.calls) != 0 || credits.delta != 0 {
		t.Fatalf("calls = %v delta = %d, want no grant, read or adjustment", credits.calls, credits.delta)
	}
}
