package youtubestudio

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestPublishedArticlesAdminPreviewAccess(t *testing.T) {
	t.Setenv("YOUTUBE_STUDIO_ROOT", youtubeStudioFixture(t))
	for _, test := range []struct {
		name string
		auth bookAuth
		want int
	}{
		{"signed out", bookAuth{}, http.StatusUnauthorized},
		{"guest", bookAuth{profile: &identitykit.Profile{IsAnonymous: true}}, http.StatusUnauthorized},
		{"Pro member", bookAuth{profile: &identitykit.Profile{ID: "pro", PlanID: "pro", SubscriptionStatus: "active"}}, http.StatusForbidden},
		{"support", bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleSupport}}, http.StatusForbidden},
		{"editor", bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleEditor}}, http.StatusForbidden},
		{"impersonating admin", bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleAdmin}, impersonating: true}, http.StatusForbidden},
		{"admin", bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleAdmin}}, http.StatusOK},
		{"platform admin", bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleOwner}}, http.StatusOK},
	} {
		t.Run(test.name, func(t *testing.T) {
			response := httptest.NewRecorder()
			bookMux(t, test.auth).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/articles/published", nil))
			if response.Code != test.want {
				t.Fatalf("status=%d want=%d body=%s", response.Code, test.want, response.Body.String())
			}
			if response.Header().Get("Cache-Control") != "private, no-store" ||
				!strings.Contains(strings.Join(response.Header().Values("Vary"), ","), "Cookie") {
				t.Fatalf("article preview must not use a public cache: %v", response.Header())
			}
		})
	}
}
