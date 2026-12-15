package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestStorageIntegrationRoutesUseExtendedTimeout(t *testing.T) {
	tests := []struct {
		method string
		path   string
		want   bool
	}{
		{method: http.MethodPost, path: "/api/profiles/me/integrations/storage/s3/test", want: true},
		{method: http.MethodGet, path: "/api/integrations/storage/google/callback", want: true},
		{method: http.MethodPost, path: "/api/resumes/r1/export-to-storage", want: false},
		{method: http.MethodGet, path: "/api/jobs/salary-insights", want: false},
	}
	for _, test := range tests {
		request := httptest.NewRequest(test.method, test.path, nil)
		if got := isStorageIntegrationRoute(request); got != test.want {
			t.Errorf("%s %s storage classified=%v want=%v", test.method, test.path, got, test.want)
		}
	}
}

// These routes save a row and then send a mail before answering, and the mail
// call has a 15 s budget of its own. Under the 10 s default a slow provider cut
// the request off after the save: the operator saw a 503 for a stored reply and
// the retry mailed the customer twice.
func TestMailRoutesOutlastTheMailSendBudget(t *testing.T) {
	const mailSendBudget = 15 * time.Second
	routes := []struct {
		method, path string
		want         bool
	}{
		{http.MethodPost, "/api/admin/feedback/6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42/reply", true},
		{http.MethodPost, "/api/auth/resend-activation", true},
		{http.MethodPost, "/api/admin/users/6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42/password-reset", true},
		{http.MethodPost, "/api/feedback/6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42/reply", false},
		{http.MethodGet, "/api/admin/feedback/6f1c2a84-1b7e-4a39-9d2e-0a5b8c7d1e42/reply", false},
	}
	for _, route := range routes {
		var got time.Duration
		handler := aiRouteTimeout(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			deadline, _ := r.Context().Deadline()
			got = time.Until(deadline)
			w.WriteHeader(http.StatusNoContent)
		}))
		handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(route.method, route.path, nil))
		if outlasts := got > mailSendBudget; outlasts != route.want {
			t.Errorf("%s %s: deadline %s, outlasts the %s mail budget = %v, want %v",
				route.method, route.path, got.Round(time.Second), mailSendBudget, outlasts, route.want)
		}
	}
}
