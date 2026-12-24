package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type learningAIRoundTripFunc func(*http.Request) (*http.Response, error)

func (fn learningAIRoundTripFunc) RoundTrip(request *http.Request) (*http.Response, error) {
	return fn(request)
}

type switchingAIKeyStore struct {
	key           string
	reads         int
	savedProvider bool
}

func (s *switchingAIKeyStore) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	s.reads++
	return s.key, true, nil
}

func (s *switchingAIKeyStore) GetActiveAIProviderForProfile(context.Context, string) (aikit.AIProviderCredential, bool, error) {
	return aikit.AIProviderCredential{}, false, nil
}

func (s *switchingAIKeyStore) ListAIProviderIntegrations(context.Context, string) ([]aikit.AIProviderIntegrationStatus, error) {
	if s.savedProvider {
		return []aikit.AIProviderIntegrationStatus{{Provider: "openai", Configured: true}}, nil
	}
	return nil, nil
}

func TestLearningAIPlatformSelectionSkipsLegacyKey(t *testing.T) {
	store := &switchingAIKeyStore{key: "legacy-key", savedProvider: true}
	platform := resumeopenai.NewClientWithKey("platform-key")
	bound, identity, err := newConfiguredLearningAIProvider(store, platform).Bind(context.Background(), "learner")
	if err != nil || bound == nil || identity.BYOK || store.reads != 0 {
		t.Fatalf("platform selection: identity=%+v reads=%d err=%v", identity, store.reads, err)
	}
	if bound.(*boundLearningAIProvider).client != platform {
		t.Fatal("platform selection did not use the platform client")
	}
}

type localOllamaStore struct {
	cred aikit.AIProviderCredential
}

func (s *localOllamaStore) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	return "", false, nil
}

func (s *localOllamaStore) GetActiveAIProviderForProfile(context.Context, string) (aikit.AIProviderCredential, bool, error) {
	return s.cred, true, nil
}

func TestLearningAIAllowsKeylessLocalProviderWithBaseURL(t *testing.T) {
	prev := resumeopenai.LocalEndpointsAllowed()
	resumeopenai.ConfigureLocalEndpoints(true)
	t.Cleanup(func() { resumeopenai.ConfigureLocalEndpoints(prev) })

	var hit bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hit = true
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"local ok"}}]}`))
	}))
	defer srv.Close()

	store := &localOllamaStore{
		cred: aikit.AIProviderCredential{
			Provider: "ollama",
			Model:    "llama3.1",
			BaseURL:  srv.URL + "/v1",
		},
	}
	bound, identity, err := newConfiguredLearningAIProvider(store, nil).Bind(context.Background(), "learner")
	if err != nil {
		t.Fatalf("Bind keyless ollama failed: %v", err)
	}
	if bound == nil || !identity.BYOK {
		t.Fatalf("expected BYOK local provider, got bound=%v identity=%+v", bound != nil, identity)
	}
	got, err := bound.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID:      "learner",
		Mode:         "recall_drill",
		SystemPolicy: "sys",
	})
	if err != nil {
		t.Fatalf("Generate against local BaseURL failed: %v", err)
	}
	if !hit || !strings.Contains(got.Text, "local ok") {
		t.Fatalf("unexpected local response: hit=%v got=%+v", hit, got)
	}
}

func TestLearningAIRecallUsesCompactGroundingAndShortOutputBudget(t *testing.T) {
	var userPrompt string
	var maxTokens int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var payload struct {
			Messages []struct {
				Role    string `json:"role"`
				Content string `json:"content"`
			} `json:"messages"`
			MaxTokens int `json:"max_tokens"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Errorf("decode request: %v", err)
		}
		maxTokens = payload.MaxTokens
		if len(payload.Messages) > 1 {
			userPrompt = payload.Messages[1].Content
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Explain the invariant from memory."}}]}`))
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := resumeopenai.NewClientWithKey("sk-test")
	provider := newConfiguredLearningAIProvider(nil, client)
	_, err := provider.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: "learner", Mode: "recall_drill", ItemID: "two-sum",
		SystemPolicy: "Only use supplied grounding.",
		Grounding: []LearningAICitation{{
			ID: "two-sum", Title: "Two Sum",
			Text: `{"title":"Two Sum","summary":"Find the pair.","learningObjectives":["Explain the invariant."],"lessonBody":{"privateMarker":"body-is-not-needed-for-recall"}}`,
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(userPrompt, "body-is-not-needed-for-recall") ||
		!strings.Contains(userPrompt, "Explain the invariant.") || maxTokens != 400 {
		t.Fatalf("recall prompt=%q maxTokens=%d", userPrompt, maxTokens)
	}
}

func TestLearningAIBoundProviderKeepsSelectedCredential(t *testing.T) {
	var authHeader string
	var personalRequestToOpenAI bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader = r.Header.Get("Authorization")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Test the invariant."}}]}`))
	}))
	defer srv.Close()
	serverHost := strings.TrimPrefix(srv.URL, "http://")
	originalTransport := http.DefaultTransport
	http.DefaultTransport = learningAIRoundTripFunc(func(request *http.Request) (*http.Response, error) {
		if request.URL.Host != "api.openai.com" {
			return nil, fmt.Errorf("unexpected AI endpoint %q", request.URL.Host)
		}
		personalRequestToOpenAI = true
		clone := request.Clone(request.Context())
		clone.URL.Scheme = "http"
		clone.URL.Host = serverHost
		clone.Host = serverHost
		return originalTransport.RoundTrip(clone)
	})
	defer func() { http.DefaultTransport = originalTransport }()
	t.Setenv("OPENAI_BASE_URL", "https://gateway.example.test")
	store := &switchingAIKeyStore{key: "sk-first"}
	provider := newConfiguredLearningAIProvider(store, nil)
	bound, identity, err := provider.Bind(context.Background(), "learner")
	if err != nil || !identity.BYOK || bound == nil || store.reads != 1 {
		t.Fatalf("bind identity=%+v reads=%d err=%v", identity, store.reads, err)
	}
	store.key = "sk-second"
	_, err = bound.Generate(context.Background(), LearningAIProviderRequest{
		OwnerID: "learner", Mode: "concept_explanation", SystemPolicy: "Use grounding.",
		Grounding: []LearningAICitation{{ID: "item", Title: "Item", Text: "Current public content."}},
	})
	if err != nil || authHeader != "Bearer sk-first" || store.reads != 1 || !personalRequestToOpenAI {
		t.Fatalf("bound credential changed: header=%q reads=%d err=%v", authHeader, store.reads, err)
	}
}

func TestLearningAICompactContextRetainsPublicProblemAfterLongLesson(t *testing.T) {
	full := LearningAICitation{
		ID: "two-sum", Title: "Two Sum",
		Text: `{"title":"Two Sum","summary":"Find a pair.","publicProblem":{"title":"Two Sum","statement":"Find two values that add to the target.","summary":"Return their indices."},"lessonBody":{"body":"` + strings.Repeat("long-lesson-text", 1000) + `"}}`,
	}
	full.CompactText = compactLearningAIContext("review_brief", full)
	bounded := sanitizeCitations([]LearningAICitation{full})[0]
	got := compactLearningAIContext("recall_drill", bounded)
	if !json.Valid([]byte(got)) || len(got) > 2400 ||
		!strings.Contains(got, "Find two values that add to the target.") ||
		strings.Contains(got, "long-lesson-text") {
		t.Fatalf("compact problem context lost or unbounded: %q", got)
	}
}

type killSwitchLearningAIStore struct {
	staff     bool
	disabled  []string
	active    aikit.AIProviderCredential
	hasActive bool
	saved     map[string]aikit.AIProviderCredential
	routes    map[string]aikit.AIFeatureRoute
	legacyKey string
}

func (s *killSwitchLearningAIStore) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	return s.legacyKey, s.legacyKey != "", nil
}

func (s *killSwitchLearningAIStore) GetActiveAIProviderForProfile(context.Context, string) (aikit.AIProviderCredential, bool, error) {
	return s.active, s.hasActive, nil
}

func (s *killSwitchLearningAIStore) ListAIProviderIntegrations(context.Context, string) ([]aikit.AIProviderIntegrationStatus, error) {
	out := make([]aikit.AIProviderIntegrationStatus, 0, len(s.saved))
	for prov, cred := range s.saved {
		out = append(out, aikit.AIProviderIntegrationStatus{
			Provider:   prov,
			Configured: strings.TrimSpace(cred.APIKey) != "",
			Active:     s.hasActive && s.active.Provider == prov,
			Model:      cred.Model,
		})
	}
	return out, nil
}

func (s *killSwitchLearningAIStore) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]aikit.AIFeatureRoute, error) {
	return s.routes, nil
}

func (s *killSwitchLearningAIStore) GetAIProviderForProfile(_ context.Context, _ string, provider string) (aikit.AIProviderCredential, bool, error) {
	cred, ok := s.saved[provider]
	return cred, ok, nil
}

func (s *killSwitchLearningAIStore) GetPlatformAISettings(context.Context) (aikit.PlatformAISettings, error) {
	return aikit.PlatformAISettings{DisabledProviders: s.disabled}, nil
}

func (s *killSwitchLearningAIStore) IsAIPlatformEligible(context.Context, string) (bool, error) {
	return s.staff, nil
}

func TestLearningAIKillSwitchBlocksDisabledPlatformFallbackAndFallsBackToStaffBYOK(t *testing.T) {
	ctx := context.Background()
	platform := resumeopenai.NewClientWithKey("sk-platform")

	// 1. Disabled platform fallback with no valid BYOK must be blocked.
	blockedStore := &killSwitchLearningAIStore{
		staff:    true,
		disabled: []string{"openai"},
	}
	prov := newConfiguredLearningAIProvider(blockedStore, platform)
	if client, byok, err := prov.ResolveClient(ctx, "staff-1"); err != nil || client != nil || byok {
		t.Fatalf("expected disabled platform fallback to be blocked, got client=%v byok=%v err=%v", client, byok, err)
	}
	if ok, err := prov.Available(ctx, "staff-1"); err != nil || ok {
		t.Fatalf("expected Available=false when platform provider disabled, got ok=%v err=%v", ok, err)
	}
	if _, err := prov.Generate(ctx, LearningAIProviderRequest{OwnerID: "staff-1", Mode: "recall_drill"}); err == nil {
		t.Fatal("expected Generate to fail when platform fallback provider is disabled")
	}

	// 2. Staff who left saved providers inactive (preferring platform) must fall back to valid BYOK when platform provider is disabled.
	staffWithBYOK := &killSwitchLearningAIStore{
		staff:    true,
		disabled: []string{"openai"},
		saved: map[string]aikit.AIProviderCredential{
			"anthropic": {Provider: "anthropic", APIKey: "sk-ant-staff", Model: "claude-sonnet-4-6"},
		},
	}
	provBYOK := newConfiguredLearningAIProvider(staffWithBYOK, platform)
	client, byok, err := provBYOK.ResolveClient(ctx, "staff-1")
	if err != nil || client == nil || !byok || client.Provider() != "anthropic" {
		t.Fatalf("expected staff fallback to BYOK anthropic when platform openai is disabled, got client=%v byok=%v err=%v", client, byok, err)
	}
}
