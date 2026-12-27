package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type failingRouteStore struct {
	*integrationStore
	err error
}

func (s *failingRouteStore) SaveAIFeatureRoutesForProfile(context.Context, string, map[string]aikit.AIFeatureRoute) error {
	return s.err
}

func TestAIFeatureRouteStoreFailureIsA500WithoutInternals(t *testing.T) {
	store := &failingRouteStore{
		integrationStore: &integrationStore{},
		err:              fmt.Errorf("begin AI routes update: %w", errors.New("dial tcp 10.0.0.5:5432: connection refused")),
	}
	h := newIntegrationHandler(store.integrationStore)
	h.repo = store
	res := serveIntegrationRequest(t, h, http.MethodPut, "/api/profiles/me/integrations/ai/routes", `{"routes":{"resume":{"provider":"openai"}}}`)
	if res.Code != http.StatusInternalServerError {
		t.Fatalf("store failure status = %d, want 500: %s", res.Code, res.Body.String())
	}
	if strings.Contains(res.Body.String(), "dial tcp") {
		t.Fatalf("store failure leaked internals: %s", res.Body.String())
	}

	store.err = fmt.Errorf("%w: AI provider %q is not configured for this account", errInvalidAIFeatureRoute, "openai")
	res = serveIntegrationRequest(t, h, http.MethodPut, "/api/profiles/me/integrations/ai/routes", `{"routes":{"resume":{"provider":"openai"}}}`)
	if res.Code != http.StatusBadRequest || !strings.Contains(res.Body.String(), "is not configured for this account") {
		t.Fatalf("invalid route status = %d, want 400 with the reason: %s", res.Code, res.Body.String())
	}
}

func TestAIRuntimeRefusesAProviderTheAdminDisabled(t *testing.T) {
	store := &integrationStore{
		platformSettings: aikit.PlatformAISettings{DisabledProviders: []string{"anthropic"}},
		credentials:      map[string]aikit.AIProviderCredential{"anthropic": {Provider: "anthropic", APIKey: "saved", Model: "claude-sonnet-4-6"}},
		statuses: []aikit.AIProviderIntegrationStatus{
			{Provider: "openai", Configured: true, Active: true, Model: "gpt-4o"},
			{Provider: "anthropic", Configured: true, Model: "claude-sonnet-4-6"},
		},
	}
	res := serveIntegrationRequest(t, newIntegrationHandler(store), http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"anthropic"}`)
	if res.Code != http.StatusForbidden || store.activeProvider != "" {
		t.Fatalf("disabled provider switch: status=%d active=%q, want 403 and unchanged", res.Code, store.activeProvider)
	}
	res = serveIntegrationRequest(t, newIntegrationHandler(store), http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"platform"}`)
	if res.Code != http.StatusOK || store.activeProvider != "platform" {
		t.Fatalf("platform switch: status=%d active=%q", res.Code, store.activeProvider)
	}
}

func TestPublicProfileLookupNormalizesLegacyNames(t *testing.T) {
	store := &lookupStore{byIDs: []identitykit.Profile{{
		ID:          "11111111-1111-4111-8111-111111111111",
		DisplayName: "Ada\u202enimda\u200b",
		AvatarSeed:  strings.Repeat("x", 200),
	}}}
	h := &Handler{repo: store, auth: lookupAuth{caller: &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}}}
	rec := serveLookup(t, h, "/api/profiles?ids=11111111-1111-4111-8111-111111111111")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	var got []PublicProfile
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v: %s", err, rec.Body.String())
	}
	if len(got) != 1 {
		t.Fatalf("got %d profiles", len(got))
	}
	if got[0].DisplayName != identitykit.NormalizeDisplayName("Ada\u202enimda\u200b") || strings.ContainsAny(got[0].DisplayName, "\u202e\u200b") {
		t.Fatalf("display name not normalized: %q", got[0].DisplayName)
	}
	if n := utf8.RuneCountInString(got[0].AvatarSeed); n != identitykit.MaxAvatarSeedRunes {
		t.Fatalf("avatar seed has %d runes, want %d", n, identitykit.MaxAvatarSeedRunes)
	}
}
