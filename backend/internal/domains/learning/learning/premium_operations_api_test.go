package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func premiumOperationsEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.FlagPrintablePacks,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "starter",
			EntitlementKey: entitlementkit.FlagPrintablePacks,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagPrintablePacks,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagTimedAssessments,
		},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPrintablePacks:   {Key: entitlementkit.FlagPrintablePacks, Kind: "flag"},
		entitlementkit.FlagTimedAssessments: {Key: entitlementkit.FlagTimedAssessments, Kind: "flag"},
	})
}

func TestGuestCanStartTimedAssessmentWithoutSavingIt(t *testing.T) {
	starts := 3
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.FlagTimedAssessments},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterTimedAssessments, Amount: &starts},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagTimedAssessments: {
			Key: entitlementkit.FlagTimedAssessments, Kind: "flag", Active: true,
		},
		entitlementkit.FlagPersonalization: {
			Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
		},
		entitlementkit.MeterTimedAssessments: {
			Key: entitlementkit.MeterTimedAssessments, Kind: "meter", Unit: "assessment", ResetPeriod: "week", Active: true,
		},
	})
	h := NewHandler(nil, guestAuth())
	h.applyEntitlementEngine(engine)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost,
		"/api/learning/premium-operations/timed-assessments/authorize",
		strings.NewReader(`{"targetId":"plan-1"}`)))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"authorized":true`) {
		t.Fatalf("guest timed assessment status=%d body=%s", rec.Code, rec.Body.String())
	}
}

type timedAssessmentGradeStore struct {
	Store
	planItems   []string
	planCreated time.Time
	evidence    map[string][]string
	progress    []ProblemProgressDTO
	progressIDs []string
	prior       *AssessmentResultDTO
	saved       []AssessmentResultDTO
}

func (s *timedAssessmentGradeStore) PrepPlanForAssessment(
	context.Context, string, string,
) (timedAssessmentPlan, bool, error) {
	return timedAssessmentPlan{
		ItemIDs: append([]string(nil), s.planItems...), CreatedAt: s.planCreated,
		EvidenceIDs: s.evidence,
	}, true, nil
}

func (s *timedAssessmentGradeStore) ListProgressByIDs(
	_ context.Context, _ string, ids []string,
) ([]ProblemProgressDTO, error) {
	s.progressIDs = append([]string(nil), ids...)
	return append([]ProblemProgressDTO(nil), s.progress...), nil
}

func (s *timedAssessmentGradeStore) GetAssessmentForGrade(
	context.Context, string, string,
) (*AssessmentResultDTO, error) {
	return s.prior, nil
}

func (s *timedAssessmentGradeStore) UpsertAssessments(
	_ context.Context, _ string, rows []AssessmentResultDTO,
) ([]AssessmentResultDTO, error) {
	s.saved = append([]AssessmentResultDTO(nil), rows...)
	return rows, nil
}

func TestTimedAssessmentGradeUsesServerRunEvidence(t *testing.T) {
	passedAt := time.Now().UTC()
	store := &timedAssessmentGradeStore{
		planItems: []string{"one", "two", "three", "four"},
		progress: []ProblemProgressDTO{
			{ProblemID: "one", RunPassed: true, RunPassedAt: &passedAt},
			{ProblemID: "two", RunPassed: true, RunPassedAt: &passedAt},
			{ProblemID: "three", RunPassed: false},
		},
		prior: &AssessmentResultDTO{CheckpointID: "mock:plan-1", Attempts: 2},
	}
	h := NewHandler(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro",
		SubscriptionStatus: "active",
	}})
	h.applyEntitlementEngine(premiumOperationsEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/premium-operations/timed-assessments/grade",
		strings.NewReader(`{"planId":"plan-1","itemIds":["one","two","three","four"]}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.saved) != 1 || store.saved[0].CheckpointID != "mock:plan-1" ||
		store.saved[0].BestPct != 50 || store.saved[0].Attempts != 3 || store.saved[0].PassedAt != nil {
		t.Fatalf("server grade not persisted from trusted run evidence: %+v", store.saved)
	}
	var body struct {
		Result AssessmentResultDTO `json:"result"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Result.BestPct != 50 || body.Result.Attempts != 3 {
		t.Fatalf("unexpected grade response: %+v", body.Result)
	}
}

// A plan built from problems already solved must not pass its mock the moment
// it opens: only a pass made since the plan existed counts.
func TestTimedAssessmentGradeIgnoresPassesFromBeforeThePlan(t *testing.T) {
	created := time.Now().UTC().Add(-time.Hour)
	before, after := created.Add(-24*time.Hour), created.Add(time.Minute)
	store := &timedAssessmentGradeStore{
		planItems: []string{"one", "two", "three", "four"}, planCreated: created,
		progress: []ProblemProgressDTO{
			{ProblemID: "one", RunPassed: true, RunPassedAt: &before},
			{ProblemID: "two", RunPassed: true, RunPassedAt: &before},
			{ProblemID: "three", RunPassed: true, RunPassedAt: &after},
			{ProblemID: "four", RunPassed: true},
		},
	}
	h := NewHandler(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro",
		SubscriptionStatus: "active",
	}})
	h.applyEntitlementEngine(premiumOperationsEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/premium-operations/timed-assessments/grade",
		strings.NewReader(`{"planId":"plan-1","itemIds":["one","two","three","four"]}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.saved) != 1 || store.saved[0].BestPct != 25 || store.saved[0].PassedAt != nil {
		t.Fatalf("passes from before the plan were graded: %+v", store.saved)
	}
}

// A plan item's pass can be latched under its canonical problem id (client
// rows) or under another item id that names it as its problem (attested runs),
// so grading reads every alias and credits the item it proves.
func TestTimedAssessmentGradeCountsPassesStoredUnderAnAlias(t *testing.T) {
	passedAt := time.Now().UTC()
	store := &timedAssessmentGradeStore{
		planItems: []string{"pos-two-sum", "three-sum", "four", "five"},
		evidence: map[string][]string{
			"pos-two-sum": {"two-sum"},
			"three-sum":   {"pos-three-sum"},
		},
		progress: []ProblemProgressDTO{
			{ProblemID: "two-sum", RunPassed: true, RunPassedAt: &passedAt},
			{ProblemID: "pos-three-sum", RunPassed: true, RunPassedAt: &passedAt},
			{ProblemID: "unrelated", RunPassed: true, RunPassedAt: &passedAt},
		},
	}
	h := NewHandler(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro",
		SubscriptionStatus: "active",
	}})
	h.applyEntitlementEngine(premiumOperationsEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/premium-operations/timed-assessments/grade",
		strings.NewReader(`{"planId":"plan-1","itemIds":["pos-two-sum","three-sum","four","five"]}`),
	))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.saved) != 1 || store.saved[0].BestPct != 50 {
		t.Fatalf("passes under an alias were not graded: %+v", store.saved)
	}
	for _, id := range []string{"pos-two-sum", "two-sum", "three-sum", "pos-three-sum", "four", "five"} {
		if !slices.Contains(store.progressIDs, id) {
			t.Fatalf("progress read %v misses %q", store.progressIDs, id)
		}
	}
}

func TestTimedAssessmentGradeRejectsItemsOutsideOwnedPlan(t *testing.T) {
	store := &timedAssessmentGradeStore{planItems: []string{"one"}}
	h := NewHandler(store, memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro",
		SubscriptionStatus: "active",
	}})
	h.applyEntitlementEngine(premiumOperationsEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(
		http.MethodPost,
		"/api/learning/premium-operations/timed-assessments/grade",
		strings.NewReader(`{"planId":"plan-1","itemIds":["outside"]}`),
	))
	if rec.Code != http.StatusBadRequest || len(store.saved) != 0 {
		t.Fatalf("status=%d saved=%+v body=%s", rec.Code, store.saved, rec.Body.String())
	}
}

func premiumOperationsMux(auth memoryRoomBookAuth, engine *entitlement.Engine) http.Handler {
	h := NewHandler(nil, auth)
	if engine != nil {
		h.applyEntitlementEngine(engine)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestPremiumOperationsFailClosedAccessMatrix(t *testing.T) {
	engine := premiumOperationsEngine()
	for _, operation := range []string{"printable-packs", "timed-assessments"} {
		path := "/api/learning/premium-operations/" + operation + "/authorize"
		freeStatus := http.StatusPaymentRequired
		guestStatus := http.StatusUnauthorized
		if operation == "printable-packs" {
			// Guests print on the free-plan grant; timed assessments stay signed-in.
			freeStatus = http.StatusOK
			guestStatus = http.StatusOK
		}
		for _, tc := range []struct {
			name   string
			auth   memoryRoomBookAuth
			engine *entitlement.Engine
			want   int
		}{
			{
				name: "guest", auth: memoryRoomBookAuth{
					code: http.StatusUnauthorized, message: "sign in required",
				}, engine: engine, want: guestStatus,
			},
			{
				name: "free", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
				}}, engine: engine, want: freeStatus,
			},
			{
				name: "starter", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "66666666-6666-4666-8666-666666666666", PlanID: "starter",
					SubscriptionStatus: "active",
				}}, engine: engine, want: freeStatus,
			},
			{
				name: "pro", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro",
					SubscriptionStatus: "active",
				}}, engine: engine, want: http.StatusOK,
			},
			{
				name: "lapsed pro", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "33333333-3333-4333-8333-333333333333", PlanID: "pro",
					SubscriptionStatus: "canceled",
				}}, engine: engine, want: freeStatus,
			},
			{
				name: "admin", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "44444444-4444-4444-8444-444444444444", PlanID: "free", IsAdmin: true,
				}}, engine: engine, want: http.StatusOK,
			},
			{
				name: "missing engine", auth: memoryRoomBookAuth{profile: &identitykit.Profile{
					ID: "55555555-5555-4555-8555-555555555555", PlanID: "pro",
					SubscriptionStatus: "active",
				}}, engine: nil, want: http.StatusServiceUnavailable,
			},
		} {
			t.Run(operation+"/"+tc.name, func(t *testing.T) {
				rec := httptest.NewRecorder()
				premiumOperationsMux(tc.auth, tc.engine).ServeHTTP(
					rec,
					httptest.NewRequest(http.MethodPost, path, nil),
				)
				if rec.Code != tc.want {
					t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.want, rec.Body.String())
				}
				if tc.want == http.StatusOK {
					if rec.Header().Get("Cache-Control") != "private, no-store" ||
						rec.Header().Get("Vary") != "Cookie" {
						t.Fatalf("unsafe headers: %v", rec.Header())
					}
				}
			})
		}
	}
}

// The client sends exactly these two operation slugs
// (web/src/platform/api/learningApi.ts: PremiumLearningOperation).
// An unknown slug is a 404 the client reads as "not authorized", so a rename on
// either side silently kills a paid feature rather than failing loudly.
func TestPremiumOperationEntitlementsMatchTheClientContract(t *testing.T) {
	want := map[string]string{
		"printable-packs":   entitlementkit.FlagPrintablePacks,
		"timed-assessments": entitlementkit.FlagTimedAssessments,
	}
	if len(premiumOperationEntitlements) != len(want) {
		t.Fatalf("operation count = %d, want %d", len(premiumOperationEntitlements), len(want))
	}
	for operation, feature := range want {
		got, ok := premiumOperationEntitlements[operation]
		if !ok {
			t.Fatalf("operation %q is not registered", operation)
		}
		if got != feature {
			t.Fatalf("operation %q maps to %q, want %q", operation, got, feature)
		}
	}
}

// Every gated operation must name a flag the entitlement registry actually
// knows; a typo here resolves to "not entitled" for everyone, including admins.
func TestPremiumOperationEntitlementsAreRegistered(t *testing.T) {
	known := make(map[string]bool, len(entitlementkit.AllFlags))
	for _, flag := range entitlementkit.AllFlags {
		known[flag] = true
	}
	for operation, feature := range premiumOperationEntitlements {
		if !known[feature] {
			t.Fatalf("operation %q gates on unknown entitlement flag %q", operation, feature)
		}
	}
}

func TestPremiumOperationUnknownNameIs404(t *testing.T) {
	rec := httptest.NewRecorder()
	premiumOperationsMux(memoryRoomBookAuth{}, premiumOperationsEngine()).ServeHTTP(
		rec,
		httptest.NewRequest(
			http.MethodPost,
			"/api/learning/premium-operations/not-real/authorize",
			nil,
		),
	)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

type ownedPlanStore struct {
	Store
	owned map[string]bool
}

func (s ownedPlanStore) PrepPlanForAssessment(
	_ context.Context, _ string, planID string,
) (timedAssessmentPlan, bool, error) {
	return timedAssessmentPlan{}, s.owned[planID], nil
}

// Only a plan the account owns keys a repeatable use. A targetId the server
// cannot tie to the account is its own use each call, or one made-up id would
// pay once for every pack in the period.
func TestPremiumOperationRefIsAnOwnedPlanOrItsOwnUse(t *testing.T) {
	h := NewHandler(ownedPlanStore{owned: map[string]bool{"owned-plan": true}}, freeAuth())
	ctx := context.Background()
	const owner = "11111111-1111-4111-8111-111111111111"
	for range 2 {
		ref, err := h.premiumOperationRef(ctx, owner, " owned-plan ")
		if err != nil || ref != "owned-plan" {
			t.Fatalf("owned plan ref = %q, %v", ref, err)
		}
	}
	first, err := h.premiumOperationRef(ctx, owner, "made-up")
	if err != nil {
		t.Fatal(err)
	}
	second, err := h.premiumOperationRef(ctx, owner, "made-up")
	if err != nil {
		t.Fatal(err)
	}
	if first == second || !strings.HasPrefix(first, "call:") {
		t.Fatalf("unowned target refs %q, %q must each count", first, second)
	}
}

// A chunked body (ContentLength -1) is still read, so its targetId reaches the
// unlock check instead of being dropped.
func TestPremiumOperationAuthorizeReadsChunkedBody(t *testing.T) {
	h := NewHandler(nil, guestAuth())
	h.applyEntitlementEngine(premiumOperationsEngine())
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost,
		"/api/learning/premium-operations/printable-packs/authorize", strings.NewReader(`{"targetId":`))
	req.ContentLength = -1
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("chunked malformed body status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}
	req = httptest.NewRequest(http.MethodPost,
		"/api/learning/premium-operations/printable-packs/authorize", strings.NewReader(`{"targetId":"pack-1"}`))
	req.ContentLength = -1
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("chunked body status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
}
