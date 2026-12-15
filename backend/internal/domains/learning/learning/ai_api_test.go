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
