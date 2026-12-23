package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestPublicAnalyticsConfigReturnsSafeProviderDefaults(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	h := NewHandler(closedTestDB(), nil, nil, nil, nil)
	h.invalidateIntegrationCache()
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/analytics/config", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/analytics/config status=%d want 200: %s", rec.Code, rec.Body.String())
	}
	var payload publicAnalyticsConfigResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode /api/analytics/config: %v", err)
	}
	for _, provider := range []string{"gtm", "ga4", "posthog", "first_party_engagement", "structured_logging"} {
		cfg, ok := payload.Providers[provider]
		if !ok {
			t.Fatalf("missing provider %q in /api/analytics/config", provider)
		}
		wantEnabled := provider != "gtm" && provider != "ga4"
		if cfg.Enabled != wantEnabled || (!wantEnabled && cfg.PublicIdentifier != "") {
			t.Fatalf("unexpected provider %q: %+v", provider, cfg)
		}
	}
	if !h.AnalyticsIntegrationEnabled(context.Background(), "first_party_engagement") {
		t.Fatal("expected nil-db AnalyticsIntegrationEnabled to fail open cleanly")
	}
}

func TestAnalyticsIntegrationKeepsOperatorOwnedProvider(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	row := analyticsIntegrationConfig{
		Provider: "gtm", PublicIdentifier: "GTM-EXAMPLE", Enabled: true, SampleRate: 0.5,
	}
	if got := analyticsIntegrationForDeployment(row); got != row {
		t.Fatalf("configured provider changed: %+v", got)
	}
}

func TestTelemetryLogSearchPatternEscapesLikeWildcards(t *testing.T) {
	if got := likeContains(`100%_a\b`); got != `%100\%\_a\\b%` {
		t.Fatalf("likeContains = %q, want %%100\\%%\\_a\\\\b%%", got)
	}
}
