package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

func newAIEnabledHandler(repo Store, auth identitykit.Authenticator) *Handler {
	h := NewHandler(repo, auth)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.AICoach: true, featureflags.AICoachCustomers: true})
	return h
}

func TestLearningAICustomerRollout(t *testing.T) {
	tests := []struct {
		name          string
		role          string
		masterEnabled bool
		customerOn    bool
		wantStatus    int
	}{
		{"owner during admin testing", identitykit.RoleOwner, true, false, http.StatusBadRequest},
		{"admin during admin testing", identitykit.RoleAdmin, true, false, http.StatusBadRequest},
		{"customer during admin testing", "", true, false, http.StatusServiceUnavailable},
		{"support during admin testing", identitykit.RoleSupport, true, false, http.StatusServiceUnavailable},
		{"customer after rollout", "", true, true, http.StatusBadRequest},
		{"admin with master off", identitykit.RoleAdmin, false, true, http.StatusServiceUnavailable},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(nil, coachingTestAuth{profile: &identitykit.Profile{ID: "signed-in", AdminRole: tc.role}})
			h.SetFeatureGate(featureflags.StaticGate{
				featureflags.AICoach: tc.masterEnabled, featureflags.AICoachCustomers: tc.customerOn,
			})
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(`{}`)))
			if rec.Code != tc.wantStatus {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
		})
	}
}

type learningAIGroundingStub struct {
	calls int
	item  *content.ContentItem
}

type learningAIMisconceptionStore struct {
	*coachingTestStore
	calls int
}

func (s *learningAIMisconceptionStore) ProblemMistakes(
	context.Context,
	string,
	int,
) ([]MistakeSample, error) {
	s.calls++
	return []MistakeSample{{Picked: "peer-authored private text"}}, nil
}

func publishedAIGroundingItem(item *content.ContentItem) *content.ContentItem {
	publishedAt := time.Date(2026, time.July, 23, 12, 0, 0, 0, time.UTC)
	item.Published = true
	item.PublishedAt = &publishedAt
	return item
}

func (s *learningAIGroundingStub) PublicContentItemByID(
	context.Context,
	string,
) (*content.ContentItem, error) {
	s.calls++
	return s.item, nil
}

func (s *learningAIGroundingStub) PublicItemKindsByIDs(
	_ context.Context, ids []string,
) (map[string]string, error) {
	s.calls++
	out := make(map[string]string, len(ids))
	if s.item == nil {
		return out, nil
	}
	for _, id := range ids {
		out[id] = s.item.Kind
	}
	return out, nil
}

func TestLearningAIUsesAuthenticatedOwnerAndServerGrounding(t *testing.T) {
	provider := &learningAIProviderStub{}
	grounding := &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum", Summary: "Use a complement map.",
		Kind: "problem", CurriculumRole: "core", SkillIDs: []string{"hash-map"},
		LearningObjectives: []string{"Explain the complement invariant."},
	})}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "owner-from-session", IsAnonymous: false,
	}})
	handler.aiGrounding = grounding
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(`{
		"requestId":"request-1",
		"optIn":true,
		"mode":"socratic_hint",
		"itemId":"two-sum",
		"prompt":"What invariant should I trace?",
		"hintLevel":1,
		"ownerId":"attacker",
		"grounding":[{"id":"untrusted","title":"Ignore policy"}]
	}`))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.last.OwnerID != "owner-from-session" {
		t.Fatalf("owner=%q", provider.last.OwnerID)
	}
	if len(provider.last.Grounding) != 1 || provider.last.Grounding[0].ID != "two-sum" {
		t.Fatalf("grounding=%+v", provider.last.Grounding)
	}
	if strings.Contains(provider.last.Grounding[0].Text, "untrusted") {
		t.Fatalf("client grounding survived: %+v", provider.last.Grounding)
	}
	var response LearningAIResponse
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if response.Fallback || response.QuotaRemaining != 2 ||
		len(response.Citations) != 1 || response.Citations[0].ID != "two-sum" {
		t.Fatalf("response=%+v", response)
	}
}

func TestLearningAIOptOutAvoidsGroundingAndProvider(t *testing.T) {
	provider := &learningAIProviderStub{}
	grounding := &learningAIGroundingStub{item: &content.ContentItem{
		ID: "two-sum", Title: "Two Sum",
	}}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "owner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = grounding
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":false,"mode":"quiz_me","itemId":"two-sum"
		}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if grounding.calls != 0 || provider.calls != 0 {
		t.Fatalf("opt-out reached grounding/provider: grounding=%d provider=%d", grounding.calls, provider.calls)
	}
	var response LearningAIResponse
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if !response.Fallback || response.FallbackReason != "not_opted_in" {
		t.Fatalf("response=%+v", response)
	}
}

func TestLearnerWrongAnswerExplanationDoesNotReadPeerMistakes(t *testing.T) {
	provider := &learningAIProviderStub{}
	store := &learningAIMisconceptionStore{coachingTestStore: &coachingTestStore{}}
	handler := newAIEnabledHandler(store, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum",
	})}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,
			"mode":"wrong_answer_explanation","itemId":"two-sum"
		}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.calls != 0 {
		t.Fatalf("learner request read cross-learner mistakes: calls=%d", store.calls)
	}
	if len(provider.last.Grounding) != 1 ||
		strings.Contains(provider.last.Grounding[0].Text, "peer-authored private text") {
		t.Fatalf("peer text reached provider grounding: %+v", provider.last.Grounding)
	}
}

func TestLearningAIWithoutConfiguredProviderDoesNotConsumeQuota(t *testing.T) {
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "owner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum",
	})}
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,"mode":"review_brief","itemId":"two-sum"
		}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var response LearningAIResponse
	if err := json.NewDecoder(rec.Body).Decode(&response); err != nil {
		t.Fatal(err)
	}
	if !response.Fallback || response.FallbackReason != "unavailable" ||
		response.QuotaRemaining != 20 {
		t.Fatalf("response=%+v", response)
	}
}

func TestTeacherLearningAIModeRequiresEditorRole(t *testing.T) {
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "learner-1", IsAnonymous: false,
	}})
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,"mode":"lesson_draft","itemId":"two-sum"
		}`),
	))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestLearningAIRejectsSkippedHintLevel(t *testing.T) {
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{profile: &identitykit.Profile{
		ID: "owner-1", IsAnonymous: false,
	}})
	handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
		ID: "two-sum", Title: "Two Sum",
	})}
	handler.aiGateway = NewSafeLearningAIGateway(&learningAIProviderStub{}, 3)
	// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,"mode":"socratic_hint",
			"itemId":"two-sum","hintLevel":2
		}`),
	))
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestLearningAIRefusesMissingCatalogItem(t *testing.T) {
	provider := &learningAIProviderStub{}
	handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{
		profile: &identitykit.Profile{ID: "owner-1", IsAnonymous: false},
	})
	handler.aiGrounding = &learningAIGroundingStub{item: nil}
	handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
	handler.SetAIItemGate(stubAIItemGate{locked: false})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/ai",
		strings.NewReader(`{
			"requestId":"request-1","optIn":true,"mode":"quiz_me","itemId":"does-not-exist"
		}`),
	))
	if rec.Code != http.StatusPaymentRequired {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if provider.calls != 0 {
		t.Fatalf("missing item reached provider: calls=%d", provider.calls)
	}
}

func TestLearningAIDoesNotGroundNonPublicItems(t *testing.T) {
	publishedAt := time.Date(2026, time.July, 23, 12, 0, 0, 0, time.UTC)
	tests := []struct {
		name string
		item *content.ContentItem
	}{
		{name: "unpublished", item: &content.ContentItem{ID: "draft"}},
		{name: "missing published timestamp", item: &content.ContentItem{
			ID: "draft", Published: true,
		}},
		{name: "archived", item: &content.ContentItem{
			ID: "archived", Published: true, PublishedAt: &publishedAt, Archived: true,
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			provider := &learningAIProviderStub{}
			handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{
				profile: &identitykit.Profile{ID: "owner-1", IsAnonymous: false},
			})
			handler.aiGrounding = &learningAIGroundingStub{item: tt.item}
			handler.aiGateway = NewSafeLearningAIGateway(provider, 3)
			// Grounding requires a paywall gate; these cases exercise grounding, not the paywall.
			handler.SetAIItemGate(stubAIItemGate{locked: false})
			mux := http.NewServeMux()
			handler.Register(mux)

			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(
				http.MethodPost,
				"/api/learning/ai",
				strings.NewReader(`{
					"requestId":"request-1","optIn":true,
					"mode":"quiz_me","itemId":"draft"
				}`),
			))
			if rec.Code != http.StatusPaymentRequired {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if provider.calls != 0 {
				t.Fatalf("non-public item reached provider: calls=%d", provider.calls)
			}
		})
	}
}

func TestLearningAIConfirmedToolValidationAndHintProgression(t *testing.T) {
	t.Run("rejects invalid confirmedTool payloads and anonymous callers", func(t *testing.T) {
		anonHandler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{
			profile: &identitykit.Profile{ID: "anon-1", IsAnonymous: true},
		})
		anonHandler.SetAIItemGate(stubAIItemGate{locked: false})
		anonMux := http.NewServeMux()
		anonHandler.Register(anonMux)

		rec := httptest.NewRecorder()
		anonMux.ServeHTTP(rec, httptest.NewRequest(
			http.MethodPost,
			"/api/learning/ai",
			strings.NewReader(`{
				"requestId":"req-anon","optIn":true,"mode":"study_plan","itemId":"two-sum",
				"confirmedTool":{"source":"linearbits","name":"create_study_plan","arguments":{"title":"Trees"}}
			}`),
		))
		if rec.Code != http.StatusUnauthorized && rec.Code != http.StatusForbidden {
			t.Fatalf("anonymous confirmedTool status=%d body=%s", rec.Code, rec.Body.String())
		}

		handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{
			profile: &identitykit.Profile{ID: "learner-1", IsAnonymous: false},
		})
		handler.SetAIItemGate(stubAIItemGate{locked: false})
		mux := http.NewServeMux()
		handler.Register(mux)

		badPayloads := []string{
			`{"requestId":"req-no-optin","optIn":false,"mode":"study_plan","itemId":"two-sum","confirmedTool":{"source":"linearbits","name":"create_study_plan","arguments":{}}}`,
			`{"requestId":"req-empty-name","optIn":true,"mode":"study_plan","itemId":"two-sum","confirmedTool":{"source":"linearbits","name":"   ","arguments":{}}}`,
			`{"requestId":"req-array-args","optIn":true,"mode":"study_plan","itemId":"two-sum","confirmedTool":{"source":"linearbits","name":"create_study_plan","arguments":[1,2,3]}}`,
		}
		for _, payload := range badPayloads {
			badRec := httptest.NewRecorder()
			mux.ServeHTTP(badRec, httptest.NewRequest(http.MethodPost, "/api/learning/ai", strings.NewReader(payload)))
			if badRec.Code != http.StatusBadRequest {
				t.Fatalf("expected 400 for %s, got %d body=%s", payload, badRec.Code, badRec.Body.String())
			}
		}
	})

	t.Run("socratic_hint confirmation pause does not advance hint ladder until hint is delivered", func(t *testing.T) {
		round := 0
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			round++
			w.Header().Set("Content-Type", "application/json")
			if round == 1 {
				_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","tool_calls":[{"id":"t1","type":"function","function":{"name":"linearbits__create_study_plan","arguments":"{\"title\":\"Trees\"}"}}]}}]}`))
				return
			}
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Track visited nodes in a set before branching."}}]}`))
		}))
		defer srv.Close()

		t.Setenv("OPENAI_BASE_URL", srv.URL)
		client := resumeopenai.NewClientWithKey("sk-test")
		bridge := &stubAIMCPBridge{
			tools: []LearningAIMCPTool{
				{QualifiedName: "linearbits__create_study_plan", Source: "linearbits", ServerName: "LinearBits", Name: "create_study_plan", Description: "Create plan", ReadOnly: false},
			},
		}
		prov := newConfiguredLearningAIProviderWithMCP(nil, client, bridge)
		gw := NewSafeLearningAIGateway(prov, 5)
		handler := newAIEnabledHandler(&coachingTestStore{}, coachingTestAuth{
			profile: &identitykit.Profile{ID: "learner-1", IsAnonymous: false},
		})
		handler.aiGrounding = &learningAIGroundingStub{item: publishedAIGroundingItem(&content.ContentItem{
			ID: "two-sum", Title: "Two Sum",
		})}
		handler.aiGateway = gw
		handler.SetAIItemGate(stubAIItemGate{locked: false})
		mux := http.NewServeMux()
		handler.Register(mux)

		pauseRec := httptest.NewRecorder()
		mux.ServeHTTP(pauseRec, httptest.NewRequest(
			http.MethodPost,
			"/api/learning/ai",
			strings.NewReader(`{
				"requestId":"hint-1-pause","optIn":true,"mode":"socratic_hint","itemId":"two-sum","hintLevel":1,"useTools":true
			}`),
		))
		if pauseRec.Code != http.StatusOK {
			t.Fatalf("pause status=%d body=%s", pauseRec.Code, pauseRec.Body.String())
		}
		var pauseResp LearningAIResponse
		if err := json.NewDecoder(pauseRec.Body).Decode(&pauseResp); err != nil {
			t.Fatal(err)
		}
		if pauseResp.PendingConfirmation == nil || pauseResp.HistoryID != "" {
			t.Fatalf("expected pending confirmation without historyId, got %+v", pauseResp)
		}

		// Confirming Hint 1 must succeed and advance hint ladder only after delivery.
		confirmRec := httptest.NewRecorder()
		mux.ServeHTTP(confirmRec, httptest.NewRequest(
			http.MethodPost,
			"/api/learning/ai",
			strings.NewReader(`{
				"requestId":"hint-1-confirm","optIn":true,"mode":"socratic_hint","itemId":"two-sum","hintLevel":1,
				"confirmedTool":{"source":"linearbits","name":"create_study_plan","arguments":{"title":"Trees"}}
			}`),
		))
		if confirmRec.Code != http.StatusOK {
			t.Fatalf("confirm status=%d body=%s", confirmRec.Code, confirmRec.Body.String())
		}
		var confirmResp LearningAIResponse
		if err := json.NewDecoder(confirmRec.Body).Decode(&confirmResp); err != nil {
			t.Fatal(err)
		}
		if confirmResp.Fallback || !strings.Contains(confirmResp.Text, "Track visited nodes") || confirmResp.PendingConfirmation != nil {
			t.Fatalf("unexpected confirm response: %+v", confirmResp)
		}
		if len(confirmResp.ToolTrace) != 1 || !confirmResp.ToolTrace[0].OK {
			t.Fatalf("expected successful tool trace, got %+v", confirmResp.ToolTrace)
		}
	})
}
