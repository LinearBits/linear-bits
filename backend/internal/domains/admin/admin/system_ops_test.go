package admin

import (
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var systemOpsPaths = []string{
	"/api/admin/system/mail",
	"/api/admin/system/webhooks",
	"/api/admin/system/jobs",
	"/api/admin/system/alerts",
	"/api/admin/system/ai-spend",
}

// Outbound mail, webhook receipts and spend describe the whole platform, so
// the System module is an owner surface: a granted admin holding every module
// still gets 403, not a narrower view.
func TestSystemOpsRoutesAreOwnerOnly(t *testing.T) {
	t.Parallel()
	every := map[string]string{}
	for _, id := range identitykit.AdminModuleIDs {
		every[id] = identitykit.GrantManage
	}
	for _, role := range []string{identitykit.RoleAdmin, identitykit.RoleSupport, identitykit.RoleEditor} {
		mux := accessMux(role, role+"@linearbits.com", every)
		for _, path := range systemOpsPaths {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
			if rec.Code != http.StatusForbidden {
				t.Errorf("GET %s as %s = %d, want 403", path, role, rec.Code)
			}
		}
	}
}

func TestSystemOpsOwnerWithoutDatabaseIs503(t *testing.T) {
	t.Parallel()
	mux := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, path := range systemOpsPaths {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusInternalServerError {
			t.Errorf("GET %s as owner without db = %d, want 500", path, rec.Code)
		}
	}
}

func TestSystemOpsRoutesAreReadOnly(t *testing.T) {
	t.Parallel()
	mux := accessMux(identitykit.RoleOwner, "owner@linearbits.com")
	for _, path := range systemOpsPaths {
		for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete} {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
			if rec.Code != http.StatusMethodNotAllowed {
				t.Errorf("%s %s = %d, want 405", method, path, rec.Code)
			}
		}
	}
}

// The alerts list says whether acknowledgements are available so the console
// can grey its "Unacknowledged only" toggle before migration 308 has run.
func TestSystemAlertsResponseCarriesAcknowledgementAvailability(t *testing.T) {
	t.Parallel()
	for _, hasAck := range []bool{true, false} {
		body := systemAlertsResponse([]systemAlertRow{}, 0, hasAck)
		requiredJSONKeys(t, body, "rows", "total", "available", "acknowledgements")
		if body["acknowledgements"] != hasAck || body["available"] != true {
			t.Errorf("hasAck=%v: body = %v", hasAck, body)
		}
		encoded, _ := json.Marshal(body)
		if !strings.Contains(string(encoded), `"rows":[]`) {
			t.Errorf("rows must encode as [] when empty: %s", encoded)
		}
	}
}

func TestParseSystemMailStatus(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		in   string
		want string
		ok   bool
	}{
		{"", "", true},
		{"  ", "", true},
		{"sent", "sent", true},
		{"FAILED", "failed", true},
		{" retrying ", "retrying", true},
		{"suppressed", "suppressed", true},
		{"pending", "pending", true},
		{"delivered", "", false},
		{"sent' or 1=1 --", "", false},
	} {
		got, ok := parseSystemMailStatus(tc.in)
		if ok != tc.ok || (ok && got != tc.want) {
			t.Errorf("parseSystemMailStatus(%q) = %q,%v want %q,%v", tc.in, got, ok, tc.want, tc.ok)
		}
	}
}

func TestParseSystemWebhookFilter(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		provider, status     string
		wantProv, wantStatus string
		ok                   bool
	}{
		{"", "", "stripe", "", true},
		{"Stripe", "FAILED", "stripe", "failed", true},
		{"stripe", "processing", "stripe", "processing", true},
		{"resend", "", "resend", "", true},
		{"resend", "processed", "resend", "processed", true},
		// Resend receipts have no failure state to filter on.
		{"resend", "failed", "", "", false},
		{"github", "", "", "", false},
		{"stripe", "bogus", "", "", false},
	} {
		p, s, ok := parseSystemWebhookFilter(tc.provider, tc.status)
		if ok != tc.ok || p != tc.wantProv || s != tc.wantStatus {
			t.Errorf("parseSystemWebhookFilter(%q,%q) = %q,%q,%v want %q,%q,%v",
				tc.provider, tc.status, p, s, ok, tc.wantProv, tc.wantStatus, tc.ok)
		}
	}
}

// A handler that crashed mid-apply leaves its Stripe event 'processing', and
// the backlog alert paged for it forever because only failed rows could be
// dismissed. One past its claim lease can be; a live claim cannot.
func TestWebhookDismissableIncludesStuckProcessing(t *testing.T) {
	t.Parallel()
	now := time.Now()
	ago := func(d time.Duration) *time.Time { at := now.Add(-d); return &at }
	for _, tc := range []struct {
		status string
		at     *time.Time
		want   bool
	}{
		{"failed", ago(time.Minute), true},
		{"processing", ago(stripeWebhookClaimLease + time.Minute), true},
		{"processing", ago(stripeWebhookClaimLease - time.Minute), false},
		{"processing", nil, false},
		{"processed", ago(48 * time.Hour), false},
	} {
		if got := webhookDismissable(tc.status, tc.at, now); got != tc.want {
			t.Errorf("webhookDismissable(%q, %v) = %v, want %v", tc.status, tc.at, got, tc.want)
		}
	}
}

func TestParseSystemSpendDays(t *testing.T) {
	t.Parallel()
	for in, want := range map[string]int{
		"": 30, "abc": 30, "0": 30, "-5": 30, "1": 1, "7": 7, " 30 ": 30, "90": 90, "365": 90,
	} {
		if got := parseSystemSpendDays(in); got != want {
			t.Errorf("parseSystemSpendDays(%q) = %d, want %d", in, got, want)
		}
	}
}

func TestClipSystemText(t *testing.T) {
	t.Parallel()
	if got := clipSystemText("  short  ", 10); got != "short" {
		t.Fatalf("trim: %q", got)
	}
	long := strings.Repeat("é", 50)
	got := clipSystemText(long, 10)
	if r := []rune(got); len(r) != 10 || r[9] != '…' {
		t.Fatalf("clip = %q (%d runes)", got, len(r))
	}
	if got := clipSystemText("bad\xffbyte", 20); got != "badbyte" {
		t.Fatalf("invalid utf8 = %q", got)
	}
	if got := clipSystemText("x", 0); got != "" {
		t.Fatalf("zero = %q", got)
	}
}

func TestSummarizeSystemSpend(t *testing.T) {
	t.Parallel()
	rows := []systemSpendRow{
		{Day: "2026-10-20", Source: "resume", Model: "gpt-4o-mini", Kind: "chat", Calls: 2, PromptTokens: 100, CompletionTokens: 40, CostCents: 1.5},
		{Day: "2026-10-21", Source: "embed", Model: "text-embedding-3-small", Kind: "embedding", Calls: 10, PromptTokens: 1000, CostCents: 0.25},
		{Day: "2026-10-21", Source: "resume", Model: "gpt-4o-mini", Kind: "chat", Calls: 1, PromptTokens: 50, CompletionTokens: 20, CostCents: 0.75},
	}
	s := summarizeSystemSpend(rows)
	if s.Total.Calls != 13 || s.Total.PromptTokens != 1150 || s.Total.CompletionTokens != 60 ||
		math.Abs(s.Total.CostCents-2.5) > 1e-9 {
		t.Fatalf("total = %+v", s.Total)
	}
	if len(s.BySource) != 2 || s.BySource[0].Key != "resume" || math.Abs(s.BySource[0].CostCents-2.25) > 1e-9 {
		t.Fatalf("by source = %+v", s.BySource)
	}
	if len(s.ByModel) != 2 || s.ByModel[0].Key != "gpt-4o-mini" {
		t.Fatalf("by model = %+v", s.ByModel)
	}
	if len(s.ByDay) != 2 || s.ByDay[0].Key != "2026-10-21" || s.ByDay[0].Calls != 11 {
		t.Fatalf("by day = %+v", s.ByDay)
	}
	empty := summarizeSystemSpend(nil)
	if empty.BySource == nil || empty.ByModel == nil || empty.ByDay == nil {
		t.Fatalf("empty summary must carry [] slices, got %+v", empty)
	}
}
