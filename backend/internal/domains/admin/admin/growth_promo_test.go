package admin

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const promoTestID = "11111111-1111-4111-8111-111111111111"

// Minting a code hands paid time to whoever holds it, so the whole module is
// the owner's: a granted admin with manage on every module still gets 403, and
// so do the legacy roles that never consult the grid.
func TestGrowthPromoRoutesAreOwnerOnly(t *testing.T) {
	t.Parallel()
	requests := func() []*http.Request {
		return []*http.Request{
			httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes", nil),
			httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes",
				strings.NewReader(`{"trial_days":30}`)),
			httptest.NewRequest(http.MethodPatch, "/api/admin/growth/promo-codes/"+promoTestID,
				strings.NewReader(`{"description":"x"}`)),
			httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes/"+promoTestID+"/archive", nil),
			httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes/"+promoTestID+"/restore", nil),
			httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes/"+promoTestID+"/redemptions", nil),
			httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes/overview?days=30", nil),
		}
	}
	cases := []struct {
		role   string
		grants map[string]string
	}{
		{identitykit.RoleAdmin, grantEveryModule(identitykit.GrantManage)},
		{identitykit.RoleSupport, nil},
		{identitykit.RoleEditor, nil},
	}
	for _, tc := range cases {
		var mux *http.ServeMux
		if tc.grants != nil {
			mux = accessMux(tc.role, tc.role+"@linearbits.com", tc.grants)
		} else {
			mux = accessMux(tc.role, tc.role+"@linearbits.com")
		}
		for _, req := range requests() {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusForbidden {
				t.Errorf("%s %s as %s = %d, want 403", req.Method, req.URL.Path, tc.role, rec.Code)
			}
		}
	}
}

func TestGrowthPromoCreateValidatesBeforeTouchingTheDatabase(t *testing.T) {
	t.Parallel()
	mux := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, tc := range []struct {
		name, body string
		want       int
	}{
		{"not json", `nope`, http.StatusBadRequest},
		{"no trial", `{}`, http.StatusBadRequest},
		{"zero trial", `{"trial_days":0}`, http.StatusBadRequest},
		{"trial past a year", `{"trial_days":366}`, http.StatusBadRequest},
		{"bad code", `{"code":"no spaces","trial_days":30}`, http.StatusBadRequest},
		{"short code", `{"code":"AB","trial_days":30}`, http.StatusBadRequest},
		{"free plan", `{"trial_days":30,"plan_ids":["free"]}`, http.StatusBadRequest},
		{"no plans", `{"trial_days":30,"plan_ids":[]}`, http.StatusBadRequest},
		{"bad interval", `{"trial_days":30,"intervals":["fortnight"]}`, http.StatusBadRequest},
		{"no intervals", `{"trial_days":30,"intervals":[]}`, http.StatusBadRequest},
		{"zero cap", `{"trial_days":30,"max_redemptions":0}`, http.StatusBadRequest},
		{"per-customer over 10", `{"trial_days":30,"per_customer_limit":11}`, http.StatusBadRequest},
		{"bad date", `{"trial_days":30,"expires_at":"next week"}`, http.StatusBadRequest},
		{"ends before it starts", `{"trial_days":30,"starts_at":"2026-12-01T00:00:00Z","expires_at":"2026-11-01T00:00:00Z"}`, http.StatusBadRequest},
		{"wrong type", `{"trial_days":"thirty"}`, http.StatusBadRequest},
		// A valid body clears validation and then meets the absent database.
		{"valid", `{"code":"freemonth","trial_days":30,"max_redemptions":100,"campaign":"fall"}`, http.StatusInternalServerError},
		{"valid generated code", `{"trial_days":14}`, http.StatusInternalServerError},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes",
				strings.NewReader(tc.body)))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestGrowthPromoRoutesRejectBadIDsAndFilters(t *testing.T) {
	t.Parallel()
	mux := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodPatch, "/api/admin/growth/promo-codes/not-a-uuid", strings.NewReader(`{}`)),
		httptest.NewRequest(http.MethodPost, "/api/admin/growth/promo-codes/not-a-uuid/archive", nil),
		httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes/not-a-uuid/redemptions", nil),
		httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes?status=bogus", nil),
		httptest.NewRequest(http.MethodGet, "/api/admin/growth/promo-codes/overview?days=3", nil),
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("%s %s = %d, want 400", req.Method, req.URL, rec.Code)
		}
	}
}

func TestApplyPromoCodeInputPatchSemantics(t *testing.T) {
	t.Parallel()
	cap5 := 5
	campaign := "fall"
	start := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	current := promoCodeSpec{
		Code: "FREEMONTH", TrialDays: 30, PlanIDs: []string{"pro"}, Intervals: []string{"month"},
		NewCustomersOnly: true, MaxRedemptions: &cap5, PerCustomerLimit: 1, StartsAt: &start,
		Active: true, Campaign: &campaign,
	}
	raw := func(s string) map[string]json.RawMessage {
		var m map[string]json.RawMessage
		if err := json.Unmarshal([]byte(s), &m); err != nil {
			t.Fatal(err)
		}
		return m
	}

	next := current
	if err := applyPromoCodeInput(&next, raw(`{"description":"New copy"}`), false); err != nil {
		t.Fatal(err)
	}
	if next.Description != "New copy" || next.MaxRedemptions == nil || next.StartsAt == nil || next.Campaign == nil {
		t.Fatalf("absent keys must stay put: %+v", next)
	}

	next = current
	if err := applyPromoCodeInput(&next, raw(`{"max_redemptions":null,"starts_at":null,"campaign":null}`), false); err != nil {
		t.Fatal(err)
	}
	if next.MaxRedemptions != nil || next.StartsAt != nil || next.Campaign != nil {
		t.Fatalf("explicit null must clear: %+v", next)
	}

	next = current
	if err := applyPromoCodeInput(&next, raw(`{"code":"freemonth","id":"x","status":"live"}`), false); err != nil {
		t.Fatalf("echoing the same code and read-only fields back is fine: %v", err)
	}
	if err := applyPromoCodeInput(&next, raw(`{"code":"OTHER"}`), false); err == nil {
		t.Fatal("a code is immutable")
	}

	created := defaultPromoCodeSpec()
	if err := applyPromoCodeInput(&created, raw(`{"description":"x"}`), true); err == nil {
		t.Fatal("create needs trial_days")
	}
}

func TestNormalizePromoCodeSpec(t *testing.T) {
	t.Parallel()
	spec := defaultPromoCodeSpec()
	spec.Code = " fall-2026 "
	spec.TrialDays = 30
	spec.PlanIDs = []string{" Pro ", "pro"}
	spec.Intervals = []string{"year", "MONTH", "month", "week"}
	blank := "  "
	spec.Campaign = &blank
	if err := normalizePromoCodeSpec(&spec); err != nil {
		t.Fatal(err)
	}
	if spec.Code != "FALL-2026" {
		t.Errorf("code = %q, want FALL-2026", spec.Code)
	}
	if strings.Join(spec.PlanIDs, ",") != "pro" {
		t.Errorf("plan_ids = %v, want [pro]", spec.PlanIDs)
	}
	if strings.Join(spec.Intervals, ",") != "week,month,year" {
		t.Errorf("intervals = %v, want cycle order", spec.Intervals)
	}
	if spec.Campaign != nil {
		t.Errorf("blank campaign = %q, want nil", *spec.Campaign)
	}
}

func TestPromoCodeStatus(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 10, 29, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	cap2 := 2
	for _, tc := range []struct {
		name             string
		archived, active bool
		starts, expires  *time.Time
		max              *int
		held             int
		want             string
	}{
		{name: "live", active: true, want: "live"},
		{name: "archived beats everything", archived: true, active: false, expires: &past, want: "archived"},
		{name: "switched off", active: false, want: "inactive"},
		{name: "scheduled", active: true, starts: &future, want: "scheduled"},
		{name: "running window", active: true, starts: &past, expires: &future, want: "live"},
		{name: "expired", active: true, expires: &past, want: "expired"},
		{name: "exhausted", active: true, max: &cap2, held: 2, want: "exhausted"},
		{name: "room left", active: true, max: &cap2, held: 1, want: "live"},
		{name: "expired before exhausted", active: true, expires: &past, max: &cap2, held: 5, want: "expired"},
	} {
		if got := promoCodeStatus(tc.archived, tc.active, tc.starts, tc.expires, tc.max, tc.held, now); got != tc.want {
			t.Errorf("%s: status = %q, want %q", tc.name, got, tc.want)
		}
	}
}

func TestPromoStatsConversionRate(t *testing.T) {
	t.Parallel()
	s := newPromoStats(2, 3, 0, 0, 1)
	if s.Redeemed != 3 || s.ConversionRate != nil {
		t.Fatalf("no settled trials: %+v, want redeemed 3 and a null rate", s)
	}
	s = newPromoStats(0, 1, 3, 1, 0)
	if s.Redeemed != 5 || s.ConversionRate == nil || *s.ConversionRate != 0.75 {
		t.Fatalf("stats = %+v, want redeemed 5 and rate 0.75", s)
	}
}

func TestNewPromoCodeIsAValidCode(t *testing.T) {
	t.Parallel()
	for days, prefix := range map[int]string{30: "MONTH-", 7: "WEEK-", 14: "2WEEKS-", 10: "TRIAL-", 365: "YEAR-"} {
		code, err := newPromoCode(days)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.HasPrefix(code, prefix) {
			t.Errorf("newPromoCode(%d) = %q, want prefix %q", days, code, prefix)
		}
		if _, ok := billing.NormalizePromoCode(code); !ok {
			t.Errorf("newPromoCode(%d) = %q, which the checkout would refuse", days, code)
		}
	}
}

func TestGrowthPromoExportSurfacesAreOwnerOnly(t *testing.T) {
	t.Parallel()
	staff := &identitykit.Profile{AdminRole: identitykit.RoleAdmin, AdminModules: grantEveryModule(identitykit.GrantManage)}
	for _, key := range []string{"growth_promo_codes", "growth_promo_redemptions"} {
		surface, ok := consoleExportSurfaces[key]
		if !ok {
			t.Fatalf("export surface %s is not registered", key)
		}
		if surface.can(staff) {
			t.Errorf("%s export is open to a granted admin; it must be owner-only", key)
		}
	}
}
