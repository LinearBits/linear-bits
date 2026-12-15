package admin

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The wallet endpoints move a learner's balance and reprice the product, so
// they are guarded by the same two permissions the rest of billing uses — and
// the split matters: "may refund a customer" and "may reprice the product" are
// different jobs, and an operator trusted with one is not automatically trusted
// with the other.

func learnTokenMux(role, email string, grants ...map[string]string) *http.ServeMux {
	mux := http.NewServeMux()
	auth := roleAuth{role: role, email: email}
	if len(grants) > 0 {
		auth.grants = grants[0]
	}
	NewHandler(nil, nil, nil, nil, auth).Register(mux)
	return mux
}

func TestLearnTokenRoutesRefuseUngrantedRoles(t *testing.T) {
	t.Parallel()
	const id = "11111111-1111-4111-8111-111111111111"
	requests := []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/admin/users/"+id+"/learn-tokens", nil),
		httptest.NewRequest(http.MethodPost, "/api/admin/users/"+id+"/learn-tokens",
			strings.NewReader(`{"delta":10,"reason":"goodwill"}`)),
		httptest.NewRequest(http.MethodGet, "/api/admin/billing/token-prices", nil),
		httptest.NewRequest(http.MethodPut, "/api/admin/billing/token-prices/code_run",
			strings.NewReader(`{"active":false}`)),
	}
	// An editor manages content, not money. Reaching any of these would let
	// them zero a price row and take the meter off the whole product.
	for _, role := range []string{identitykit.RoleEditor} {
		for _, req := range requests {
			rec := httptest.NewRecorder()
			learnTokenMux(role, role+"@linearbits.com").ServeHTTP(rec, req.Clone(req.Context()))
			if rec.Code != http.StatusForbidden && rec.Code != http.StatusUnauthorized {
				t.Errorf("%s %s as %s = %d, want 401/403",
					req.Method, req.URL.Path, role, rec.Code)
			}
		}
	}
}

func TestCatalogGrantCannotReadTokenPrices(t *testing.T) {
	t.Parallel()
	mux := learnTokenMux(identitykit.RoleAdmin, "catalog@linearbits.com", map[string]string{
		identitykit.ModuleBillingCatalog: identitykit.GrantView,
	})
	read := httptest.NewRecorder()
	mux.ServeHTTP(read, httptest.NewRequest(http.MethodGet, "/api/admin/billing/token-prices", nil))
	if read.Code != http.StatusForbidden {
		t.Fatalf("catalog-granted admin read token prices: %d, want 403", read.Code)
	}
	write := httptest.NewRecorder()
	mux.ServeHTTP(write, httptest.NewRequest(http.MethodPut, "/api/admin/billing/token-prices/code_run",
		strings.NewReader(`{"active":false}`)))
	if write.Code != http.StatusForbidden {
		t.Fatalf("catalog viewer changed token prices: %d", write.Code)
	}
}

func TestLearnTokenAdjustmentValidation(t *testing.T) {
	t.Parallel()
	const id = "11111111-1111-4111-8111-111111111111"
	cases := map[string]string{
		// A ledger row that says nothing is indistinguishable from a mistake
		// when the next person reads it back.
		"no reason":     `{"delta":10}`,
		"blank reason":  `{"delta":10,"reason":"   "}`,
		"zero delta":    `{"delta":0,"reason":"why"}`,
		"absurd credit": `{"delta":1000000,"reason":"slipped digit"}`,
		"absurd debit":  `{"delta":-1000000,"reason":"slipped digit"}`,
		"not json":      `nope`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost,
				"/api/admin/users/"+id+"/learn-tokens", strings.NewReader(body))
			learnTokenMux(identitykit.RoleOwner, "owner@linearbits.com").ServeHTTP(rec, req)
			// Never 200: an owner is allowed to adjust, not to adjust badly.
			if rec.Code == http.StatusOK {
				t.Fatalf("%s was accepted: %s", name, rec.Body.String())
			}
		})
	}
}

func TestTokenPriceUpdateRefusesANonPositiveCost(t *testing.T) {
	t.Parallel()
	// billing.token_prices CHECKs cost > 0, and "free" is expressed by
	// deactivating the row. Accepting 0 here would fail at the database with a
	// constraint error an operator cannot act on.
	for _, body := range []string{`{"cost":0}`, `{"cost":-1}`} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPut,
			"/api/admin/billing/token-prices/code_run", strings.NewReader(body))
		learnTokenMux(identitykit.RoleOwner, "owner@linearbits.com").ServeHTTP(rec, req)
		if rec.Code == http.StatusOK {
			t.Fatalf("cost %s was accepted: %s", body, rec.Body.String())
		}
		if rec.Code == http.StatusBadRequest &&
			!strings.Contains(rec.Body.String(), "active=false") {
			t.Errorf("the refusal should point at the kill switch: %s", rec.Body.String())
		}
	}
}

func TestLedgerLimitIsBounded(t *testing.T) {
	t.Parallel()
	cases := map[string]int{
		"":       defaultLedgerPage,
		"10":     10,
		"0":      defaultLedgerPage,
		"-5":     defaultLedgerPage,
		"abc":    defaultLedgerPage,
		"100000": maxLedgerPage,
	}
	for raw, want := range cases {
		req := httptest.NewRequest(http.MethodGet,
			"/api/admin/users/x/learn-tokens?limit="+raw, nil)
		if got := ledgerLimit(req); got != want {
			t.Errorf("limit=%q -> %d, want %d", raw, got, want)
		}
	}
}

func TestTruncateRunesKeepsWholeCharacters(t *testing.T) {
	t.Parallel()
	arabic := strings.Repeat("ع", 250)
	if got := truncateRunes(arabic, maxTokenReasonRunes); utf8.RuneCountInString(got) != 200 {
		t.Fatalf("kept %d characters, want 200", utf8.RuneCountInString(got))
	}
	if got := truncateRunes("short", maxTokenReasonRunes); got != "short" {
		t.Fatalf("short reason changed to %q", got)
	}
}
