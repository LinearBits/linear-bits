package reminders

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSameOriginEmailPreferenceLocalDevelopment(t *testing.T) {
	tests := []struct {
		name      string
		env       string
		origin    string
		fetchSite string
		want      bool
	}{
		{name: "local development ports", env: "development", origin: "http://127.0.0.1:4521", fetchSite: "same-site", want: true},
		{name: "production ports", env: "production", origin: "http://127.0.0.1:4521", fetchSite: "same-site"},
		{name: "different host", env: "development", origin: "http://localhost:4521", fetchSite: "same-site"},
		{name: "cross site", env: "development", origin: "http://127.0.0.1:4521", fetchSite: "cross-site"},
		{name: "same origin", env: "production", origin: "http://127.0.0.1:8270", fetchSite: "same-origin", want: true},
		{name: "empty origin rejected in prod", env: "production", origin: "", fetchSite: ""},
		{name: "empty origin allowed when Sec-Fetch-Site is same-origin", env: "production", origin: "", fetchSite: "same-origin", want: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("APP_ENV", tt.env)
			t.Setenv("GO_ENV", "")
			t.Setenv("ENVIRONMENT", "")
			t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
			r := httptest.NewRequest(http.MethodPut, "http://127.0.0.1:8270/api/learning-email/preferences", nil)
			r.Header.Set("Origin", tt.origin)
			r.Header.Set("Sec-Fetch-Site", tt.fetchSite)
			if got := sameOriginEmailPreference(r); got != tt.want {
				t.Fatalf("sameOriginEmailPreference()=%t, want %t", got, tt.want)
			}
		})
	}
}
