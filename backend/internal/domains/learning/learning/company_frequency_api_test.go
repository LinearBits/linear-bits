package learning

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestCompanyFrequencyIsServedToProOnly(t *testing.T) {
	path := filepath.Join(t.TempDir(), "frequency.json")
	profile := func(plan, status string) memoryRoomBookAuth {
		return memoryRoomBookAuth{profile: &identitykit.Profile{
			ID: "22222222-2222-4222-8222-222222222222", PlanID: plan, SubscriptionStatus: status,
		}}
	}
	get := func(auth memoryRoomBookAuth) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h := techPrepHandler(newFakeCompanyLoopStore(), auth)
		h.companyFrequency.path = func() string { return path }
		muxFor(h).ServeHTTP(
			rec, httptest.NewRequest(http.MethodGet, "/api/learning/company-frequency", nil))
		return rec
	}

	rec := get(profile("pro", "active"))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"available":false`) {
		t.Fatalf("without the dataset = %d %s", rec.Code, rec.Body)
	}

	if err := os.WriteFile(path, []byte(`{"maxCompanies":14,"aliases":{"alias":"two-sum"},"items":{"two-sum":{
		"companyCount":5,"score":36,"tier":"high","reportCount":1,"latestReportedAt":"2025-11-07","recency":"recent",
		"reports":[{"sourceId":"r1","companyId":"google","label":"Google onsite","reportedAt":"2025-11-07"}]}}}`), 0o600); err != nil {
		t.Fatal(err)
	}
	rec = get(profile("pro", "active"))
	var data CompanyFrequencyResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &data); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("pro = %d %v %s", rec.Code, err, rec.Body)
	}
	if item := data.Items["two-sum"]; !data.Available || item.Score != 36 || item.LatestReportedAt != "2025-11-07" || data.Aliases["alias"] != "two-sum" {
		t.Fatalf("pro data = %+v", data)
	}
	if got := rec.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("cache control = %q", got)
	}

	if rec := get(memoryRoomBookAuth{code: http.StatusUnauthorized, message: "sign in required"}); rec.Code != http.StatusUnauthorized || strings.Contains(rec.Body.String(), "score") {
		t.Fatalf("guest = %d %s", rec.Code, rec.Body)
	}
	for name, auth := range map[string]memoryRoomBookAuth{
		"free":      profile("free", ""),
		"starter":   profile("starter", "active"),
		"cancelled": profile("pro", "canceled"),
	} {
		if rec := get(auth); rec.Code != http.StatusForbidden || strings.Contains(rec.Body.String(), "score") {
			t.Fatalf("%s = %d %s", name, rec.Code, rec.Body)
		}
	}

	if err := os.WriteFile(path, []byte(`{"items":{}}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if rec := get(profile("pro", "active")); rec.Code != http.StatusInternalServerError {
		t.Fatalf("broken dataset = %d %s", rec.Code, rec.Body)
	}
}
