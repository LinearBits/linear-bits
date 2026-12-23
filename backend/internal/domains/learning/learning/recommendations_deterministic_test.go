package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Mastery and recommendations are deterministic. These tests wire a Pad client
// and the gateway's raw attempt history and prove neither is consulted.

// learnerSignalStore is recoTestStore plus the gateway's attempt history.
type learnerSignalStore struct {
	recoTestStore
	attempts     []mlAttempt
	attemptReads atomic.Int32
}

func (s *learnerSignalStore) MLRecentAttempts(_ context.Context, _ string, limit int) ([]mlAttempt, error) {
	s.attemptReads.Add(1)
	if len(s.attempts) > limit {
		return s.attempts[len(s.attempts)-limit:], nil
	}
	return s.attempts, nil
}

func padCalls(pad *stubPadMLRaw) []stubRawCall {
	pad.mu.Lock()
	defer pad.mu.Unlock()
	return append([]stubRawCall(nil), pad.calls...)
}

var signalClock = time.Date(2026, 10, 1, 9, 0, 0, 0, time.UTC)

func signalAttempts(problem, tag string, n int) []mlAttempt {
	out := make([]mlAttempt, n)
	for i := range out {
		out[i] = mlAttempt{
			ProblemID: problem, Tag: tag, Correct: i%2 == 0, Kind: "quiz",
			CreatedAt: signalClock.Add(time.Duration(i) * time.Hour).Format(time.RFC3339),
		}
	}
	return out
}

func concatAttempts(groups ...[]mlAttempt) []mlAttempt {
	var out []mlAttempt
	for _, group := range groups {
		out = append(out, group...)
	}
	return out
}

// --- mastery endpoint ----------------------------------------------------------

func masterySignalStore() *learnerSignalStore {
	return &learnerSignalStore{
		recoTestStore: recoTestStore{stats: []SkillMasteryStat{
			{SkillID: "arrays", MasteryPct: 40, EvidenceCount: 10, RepItemID: "two-sum"},
			{SkillID: "graphs", MasteryPct: 70, EvidenceCount: 10, RepItemID: "course-schedule"},
		}},
		attempts: concatAttempts(
			signalAttempts("two-sum", "array", 12),
			signalAttempts("course-schedule", "graph", 3),
			signalAttempts("number-of-islands", "bfs", 2),
			signalAttempts("mystery", "untagged", 1),
		),
	}
}

func fetchMasterySkills(t *testing.T, h *Handler) []SkillMasteryDTO {
	t.Helper()
	rec := httptest.NewRecorder()
	h.handleGetMastery(rec, httptest.NewRequest(http.MethodGet, "/api/learning/mastery", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("mastery status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		PolicyVersion string            `json:"policyVersion"`
		Skills        []SkillMasteryDTO `json:"skills"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.PolicyVersion != MLMasteryPolicyVersion {
		t.Fatalf("policyVersion = %q", body.PolicyVersion)
	}
	return body.Skills
}

func masteryHandler(store Store, pad PadMLClient) *Handler {
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{ID: "owner-1"}})
	if pad != nil {
		h.ConfigurePadML(pad)
	}
	return h
}

func TestMasteryUsesOnlyStatisticalEvidenceEvenWithAPadClient(t *testing.T) {
	store := masterySignalStore()
	pad := newStubPadMLRaw()
	h := masteryHandler(store, pad)
	want := []SkillMasteryDTO{
		{SkillID: "arrays", MasteryPct: 40, EvidenceCount: 10, Source: "statistical"},
		{SkillID: "graphs", MasteryPct: 70, EvidenceCount: 10, Source: "statistical"},
	}
	for range 2 {
		if got := fetchMasterySkills(t, h); !reflect.DeepEqual(got, want) {
			t.Fatalf("mastery = %+v, want %+v", got, want)
		}
	}
	if n := len(padCalls(pad)); n != 0 {
		t.Fatalf("Pad calls = %d, want 0", n)
	}
	if reads := store.attemptReads.Load(); reads != 0 {
		t.Fatalf("raw attempt-history reads = %d, want 0", reads)
	}
}

// --- recommendations -----------------------------------------------------------

func recommendationSignalStore() *learnerSignalStore {
	now := time.Now()
	return &learnerSignalStore{
		recoTestStore: recoTestStore{
			due: []ReviewCardDTO{
				{ProblemID: "r-old", Due: now.Add(-3 * time.Hour)},
				{ProblemID: "r-mid", Due: now.Add(-2 * time.Hour)},
				{ProblemID: "r-new", Due: now.Add(-1 * time.Hour)},
			},
			stats: []SkillMasteryStat{
				{SkillID: "arrays", MasteryPct: 40, EvidenceCount: 10, RepItemID: "two-sum"},
				{SkillID: "graphs", MasteryPct: 60, EvidenceCount: 10, RepItemID: "course-schedule"},
			},
		},
		attempts: concatAttempts(
			signalAttempts("r-old", "string", 2),
			signalAttempts("r-mid", "string", 2),
			signalAttempts("r-new", "tree", 2),
			signalAttempts("two-sum", "array", 12),
			signalAttempts("course-schedule", "graph", 12),
		),
	}
}

var deterministicRecoOrder = []string{"r-old", "r-mid", "r-new", "two-sum", "course-schedule"}

func recoHandler(store Store, pad PadMLClient) *Handler {
	h := NewHandler(store, gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "pro", SubscriptionStatus: "active",
	}})
	h.problemGate = openProblemGate{}
	h.applyEntitlementEngine(entitlement.NewMemoryEngine(nil, nil, nil))
	if pad != nil {
		h.ConfigurePadML(pad)
	}
	return h
}

func recoItems(recs []LearningRecommendation) []string {
	out := make([]string, len(recs))
	for i, rec := range recs {
		out[i] = rec.ItemID
	}
	return out
}

func TestFreeRecommendationsUseLocalSignalsWithoutHostedInference(t *testing.T) {
	pad := newStubPadMLRaw()
	h := recoHandler(recommendationSignalStore(), pad)
	h.auth = gradeTestAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", PlanID: "free",
	}}
	got := fetchRecommendations(t, h)
	if !reflect.DeepEqual(recoItems(got), deterministicRecoOrder) || len(padCalls(pad)) != 0 {
		t.Fatalf("Free ranking should remain deterministic: items=%v models=%v", recoItems(got), padCalls(pad))
	}
}

func TestProRecommendationsRemainDeterministicWithLegacySignalsAvailable(t *testing.T) {
	store := recommendationSignalStore()
	pad := newStubPadMLRaw()
	h := recoHandler(store, pad)
	for range 2 {
		recs := fetchRecommendations(t, h)
		if got := recoItems(recs); !reflect.DeepEqual(got, deterministicRecoOrder) {
			t.Fatalf("order = %v, want %v", got, deterministicRecoOrder)
		}
		for _, rec := range recs {
			if rec.PolicyVersion != DeterministicRecommendationPolicy ||
				rec.ID != DeterministicRecommendationPolicy+":"+string(rec.ReasonCode)+":"+rec.ItemID {
				t.Fatalf("unexpected recommendation policy or ID: %+v", rec)
			}
			if rec.ReasonCode == RecommendationOverdueReview && rec.Reason != "This review is overdue and ready now." {
				t.Fatalf("unexpected review reason: %q", rec.Reason)
			}
		}
	}
	if len(padCalls(pad)) != 0 || store.attemptReads.Load() != 0 {
		t.Fatalf("legacy signals consulted: Pad calls=%+v history reads=%d", padCalls(pad), store.attemptReads.Load())
	}
}

func TestRecommendationsUseAvailableDeterministicEvidence(t *testing.T) {
	cases := []struct {
		name string
		trim func(*learnerSignalStore)
		want []string
	}{
		{
			name: "reviews only",
			trim: func(s *learnerSignalStore) { s.stats = nil },
			want: []string{"r-old", "r-mid", "r-new"},
		},
		{
			name: "weak skills only",
			trim: func(s *learnerSignalStore) { s.due = nil },
			want: []string{"two-sum", "course-schedule"},
		},
		{
			name: "no raw attempt history for any candidate",
			trim: func(s *learnerSignalStore) {
				s.attempts = signalAttempts("unrelated", "bfs", 4)
			},
			want: deterministicRecoOrder,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := recommendationSignalStore()
			tc.trim(store)
			pad := newStubPadMLRaw()
			recs := fetchRecommendations(t, recoHandler(store, pad))
			if got := recoItems(recs); !reflect.DeepEqual(got, tc.want) {
				t.Fatalf("order = %v, want %v", got, tc.want)
			}
			if len(padCalls(pad)) != 0 || store.attemptReads.Load() != 0 {
				t.Fatalf("legacy signals consulted: Pad calls=%+v history reads=%d", padCalls(pad), store.attemptReads.Load())
			}
		})
	}
}

func TestRecommendationsUnchangedWithoutSignals(t *testing.T) {
	cases := []struct {
		name string
		pad  func() PadMLClient
	}{
		{name: "pad not configured", pad: func() PadMLClient { return nil }},
		{name: "typed client without the raw surface", pad: func() PadMLClient {
			return stubPadMLEchoes{available: true}
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := recommendationSignalStore()
			pad := tc.pad()
			h := recoHandler(store, pad)
			recs := fetchRecommendations(t, h)
			if got := recoItems(recs); !reflect.DeepEqual(got, deterministicRecoOrder) {
				t.Fatalf("order = %v, want %v", got, deterministicRecoOrder)
			}
			for _, rec := range recs {
				if rec.PolicyVersion != DeterministicRecommendationPolicy {
					t.Fatalf("policy = %q", rec.PolicyVersion)
				}
				if rec.ReasonCode == RecommendationOverdueReview && rec.Reason != "This review is overdue and ready now." {
					t.Fatalf("reason = %q", rec.Reason)
				}
			}
			if store.attemptReads.Load() != 0 {
				t.Fatalf("attempt history read %d times", store.attemptReads.Load())
			}
			if raw, ok := pad.(*stubPadMLRaw); ok && len(padCalls(raw)) != 0 {
				t.Fatalf("pad called: %+v", padCalls(raw))
			}
		})
	}
}
