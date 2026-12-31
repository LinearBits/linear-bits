package admin

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func TestHandlePublicAppsConfig(t *testing.T) {
	h := NewHandler(nil, nil, nil, nil, nil,
		WithFeatureFlagService(featureflags.NewService(nil)),
		WithPublicAppURLs(PublicAppURLs{
			Learn: "https://linearbits.com/learn/",
			ERP:   "https://linearbits.com/erp",
			Jobs:  "https://linearbits.com/jobs",
		}),
	)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/config/apps", nil)
	handlePublicAppsConfig(h, rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var payload struct {
		Apps      []PublicAppEntry  `json:"apps"`
		BasePaths map[string]string `json:"basePaths"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if payload.BasePaths["learn"] != "https://linearbits.com/learn" {
		t.Fatalf("learn base path = %q", payload.BasePaths["learn"])
	}
	if len(payload.Apps) != 4 {
		t.Fatalf("apps count = %d, want 4", len(payload.Apps))
	}
}
