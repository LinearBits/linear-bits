package profile

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// ERP workspace accounts are matched by the closing account's email, so they
// are shut before the erasure clears it, and only by an email it verified.
func TestClosureDetachesERPAccountsBeforeErasure(t *testing.T) {
	for _, tc := range []struct {
		name      string
		verified  bool
		wantEmail string
	}{
		{name: "unverified", verified: false, wantEmail: ""},
		{name: "verified", verified: true, wantEmail: "ada@example.com"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := learner()
			if tc.verified {
				at := time.Now()
				p.EmailVerifiedAt = &at
			}
			h, closer, _, mux := closureHandler(t, p)
			var calls []string
			WithERPClosureHooks(nil, func(_ context.Context, profileID, email string) error {
				if len(closer.anonymized) != 0 {
					t.Fatal("ERP accounts were detached after the profile was erased")
				}
				calls = append(calls, profileID+"|"+email)
				return nil
			})(h)
			if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusOK {
				t.Fatalf("got %d: %s", rec.Code, rec.Body.String())
			}
			if len(calls) != 1 || calls[0] != "p1|"+tc.wantEmail {
				t.Fatalf("detach calls = %v, want [p1|%s]", calls, tc.wantEmail)
			}
			if len(closer.anonymized) != 1 {
				t.Fatal("the profile was not erased")
			}
		})
	}
}

// A closure that would leave an ERP workspace with nobody to run it asks for
// another admin first, before billing or anything else irreversible.
func TestClosureAsksForAnotherERPAdminFirst(t *testing.T) {
	at := time.Now()
	p := learner()
	p.EmailVerifiedAt = &at
	h, closer, canceller, mux := closureHandler(t, p)
	var asked []string
	detach := func(context.Context, string, string) error {
		t.Fatal("ERP accounts were detached despite the refusal")
		return nil
	}
	WithERPClosureHooks(func(_ context.Context, profileID, email string) ([]string, error) {
		asked = append(asked, profileID+"|"+email)
		return []string{"Ada's Bakery"}, nil
	}, detach)(h)
	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "Ada's Bakery") {
		t.Fatalf("got %d: %s", rec.Code, rec.Body.String())
	}
	if len(asked) != 1 || asked[0] != "p1|ada@example.com" {
		t.Fatalf("admin check calls = %v", asked)
	}
	if len(canceller.called) != 0 || len(closer.anonymized) != 0 {
		t.Fatal("billing was cancelled or the profile erased before the refusal")
	}

	WithERPClosureHooks(func(context.Context, string, string) ([]string, error) { return nil, errors.New("erp down") }, detach)(h)
	if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusServiceUnavailable || len(canceller.called) != 0 {
		t.Fatalf("an unreadable check must stop closure first: %d, cancelled %v", rec.Code, canceller.called)
	}
}

func TestClosureStopsWhenERPAccountsCannotBeDetached(t *testing.T) {
	h, closer, _, mux := closureHandler(t, learner())
	WithERPClosureHooks(nil, func(context.Context, string, string) error { return errors.New("erp down") })(h)
	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("got %d, want 502", rec.Code)
	}
	if len(closer.anonymized) != 0 {
		t.Fatal("the profile was erased while its ERP accounts stayed open")
	}
}

func TestDetachERPAccountsWithoutAHook(t *testing.T) {
	if err := DetachERPAccounts(context.Background(), nil, "p1", "ada@example.com", true); err != nil {
		t.Fatalf("no ERP mounted: err = %v, want nil", err)
	}
}

func TestExportFailsWhenERPWorkspacesCannotBeRead(t *testing.T) {
	p := learner()
	at := time.Now()
	p.EmailVerifiedAt = &at
	h, _, _, mux := closureHandler(t, p)
	WithERPExportHook(func(context.Context, string, string) ([]map[string]any, error) {
		return nil, errors.New("erp down")
	})(h)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/profiles/me/export", nil))
	if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("got %d (Retry-After %q), want 503 with Retry-After: an export missing its ERP section must not look complete",
			rec.Code, rec.Header().Get("Retry-After"))
	}
}
