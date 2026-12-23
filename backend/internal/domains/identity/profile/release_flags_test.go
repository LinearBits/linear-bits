package profile

import (
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The three writes that store or switch on a BYOK coach key close with
// `ai_coach`; reading and deleting a stored key stay open so a learner can
// always see and remove what they saved.
var aiCoachClosedRoutes = []struct{ method, path, body string }{
	{http.MethodPut, "/api/profiles/me/integrations/ai/openai", `{"apiKey":"sk-test"}`},
	{http.MethodPatch, "/api/profiles/me/integrations/ai/openai", `{"apiKey":"sk-test"}`},
	{http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"openai"}`},
}

func TestAICoachFlagOffRefusesKeyWrites(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
	handler := newIntegrationHandler(store)
	// Jobs members may manage keys too; close Jobs so only the coach flag decides.
	WithFeatureGate(featureflags.StaticGate{featureflags.AICoach: false, featureflags.JobsCustomers: false})(handler)
	for _, route := range aiCoachClosedRoutes {
		t.Run(route.method+" "+route.path, func(t *testing.T) {
			rec := serveIntegrationRequest(t, handler, route.method, route.path, route.body)
			if rec.Code != http.StatusServiceUnavailable ||
				rec.Header().Get("Retry-After") != "60" ||
				!strings.Contains(rec.Body.String(), "feature temporarily unavailable") {
				t.Fatalf("status=%d headers=%v body=%s", rec.Code, rec.Header(), rec.Body.String())
			}
		})
	}
	if len(store.credentials) != 0 {
		t.Fatalf("a refused write still stored a key: %v", store.credentials)
	}
}

func TestAICoachFlagOnServesKeyWrites(t *testing.T) {
	handler := newIntegrationHandler(&integrationStore{credentials: map[string]aikit.AIProviderCredential{}})
	for _, route := range aiCoachClosedRoutes {
		rec := serveIntegrationRequest(t, handler, route.method, route.path, route.body)
		if rec.Code == http.StatusServiceUnavailable &&
			strings.Contains(rec.Body.String(), "feature temporarily unavailable") {
			t.Fatalf("%s %s refused with the flag on: %s", route.method, route.path, rec.Body.String())
		}
	}
}

func TestAICoachCustomerRolloutGuardsKeyWrites(t *testing.T) {
	for _, role := range []string{"", identitykit.RoleSupport, identitykit.RoleAdmin, identitykit.RoleOwner} {
		t.Run(role, func(t *testing.T) {
			store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
			handler := newIntegrationHandler(store)
			handler.auth = integrationAuth{role: role}
			WithFeatureGate(featureflags.StaticGate{featureflags.AICoach: true, featureflags.AICoachCustomers: false, featureflags.JobsCustomers: false})(handler)
			for _, route := range aiCoachClosedRoutes {
				rec := serveIntegrationRequest(t, handler, route.method, route.path, route.body)
				if role == identitykit.RoleAdmin || role == identitykit.RoleOwner {
					if rec.Code == http.StatusServiceUnavailable {
						t.Fatalf("admin refused %s %s: %s", route.method, route.path, rec.Body.String())
					}
				} else if rec.Code != http.StatusServiceUnavailable {
					t.Fatalf("customer allowed %s %s: %d", route.method, route.path, rec.Code)
				}
			}
		})
	}
}
