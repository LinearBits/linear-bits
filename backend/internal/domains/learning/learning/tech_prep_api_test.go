package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeTechPrepStore struct {
	Store
	profiles map[string]TechPrepProfileDTO
	skills   map[string]map[string]TechPrepSkillStateDTO
	attempts map[string][]TechPrepAttemptDTO
}

func newFakeTechPrepStore() *fakeTechPrepStore {
	return &fakeTechPrepStore{
		profiles: map[string]TechPrepProfileDTO{},
		skills:   map[string]map[string]TechPrepSkillStateDTO{},
		attempts: map[string][]TechPrepAttemptDTO{},
	}
}

func (f *fakeTechPrepStore) GetTechPrepState(_ context.Context, ownerID string) (TechPrepStateResponse, error) {
	prof, ok := f.profiles[ownerID]
	if !ok {
		prof = TechPrepProfileDTO{CategoryOrder: []string{}, StudyPackItems: []TechStudyPackItemDTO{}}
	}
	skillList := []TechPrepSkillStateDTO{}
	for _, s := range f.skills[ownerID] {
		skillList = append(skillList, s)
	}
	attempts := append([]TechPrepAttemptDTO{}, f.attempts[ownerID]...)
	stats := map[string]TechPrepSkillStatsDTO{}
	for _, a := range attempts {
		pct := scorePercent(a.Score, a.Total)
		st, exists := stats[a.SkillID]
		if !exists {
			ts := a.CreatedAt
			st = TechPrepSkillStatsDTO{
				SkillID: a.SkillID, AttemptCount: 1, BestScorePct: pct, LatestScorePct: pct, LastAttemptAt: &ts,
			}
		} else {
			st.AttemptCount++
			if pct > st.BestScorePct {
				st.BestScorePct = pct
			}
		}
		stats[a.SkillID] = st
	}
	return TechPrepStateResponse{
		Profile:        prof,
		Skills:         skillList,
		RecentAttempts: attempts,
		StatsBySkill:   stats,
	}, nil
}

func (f *fakeTechPrepStore) UpsertTechPrepProfile(
	_ context.Context, ownerID string, profile TechPrepProfileDTO,
) (TechPrepProfileDTO, error) {
	now := time.Now().UTC()
	profile.UpdatedAt = &now
	f.profiles[ownerID] = profile
	return profile, nil
}

func (f *fakeTechPrepStore) UpsertTechPrepSkillState(
	_ context.Context, ownerID string, state TechPrepSkillStateDTO,
) (TechPrepSkillStateDTO, error) {
	if f.skills[ownerID] == nil {
		f.skills[ownerID] = map[string]TechPrepSkillStateDTO{}
	}
	state.UpdatedAt = time.Now().UTC()
	if state.PracticedQuestionIDs == nil {
		state.PracticedQuestionIDs = []string{}
	}
	f.skills[ownerID][state.SkillID] = state
	return state, nil
}

func (f *fakeTechPrepStore) SaveTechPrepQuestionPracticed(
	_ context.Context, ownerID, skillID, questionID string, practiced bool,
) (TechPrepSkillStateDTO, error) {
	if f.skills[ownerID] == nil {
		f.skills[ownerID] = map[string]TechPrepSkillStateDTO{}
	}
	cur := f.skills[ownerID][skillID]
	cur.SkillID = skillID
	if cur.Mastery == "" {
		cur.Mastery = techPrepMasteryNotStarted
	}
	if practiced && cur.Mastery == techPrepMasteryNotStarted {
		cur.Mastery = techPrepMasteryStudying
	}
	next := make([]string, 0, len(cur.PracticedQuestionIDs)+1)
	found := false
	for _, id := range cur.PracticedQuestionIDs {
		if id == questionID {
			found = true
			if practiced {
				next = append(next, id)
			}
			continue
		}
		next = append(next, id)
	}
	if practiced && !found {
		next = append(next, questionID)
	}
	cur.PracticedQuestionIDs = next
	cur.UpdatedAt = time.Now().UTC()
	f.skills[ownerID][skillID] = cur
	return cur, nil
}

func (f *fakeTechPrepStore) InsertTechPrepAttempt(
	_ context.Context, ownerID string, attempt TechPrepAttemptDTO,
) (TechPrepAttemptDTO, TechPrepSkillStatsDTO, *TechPrepSkillStateDTO, error) {
	attempt.ID = "att-1"
	attempt.CreatedAt = time.Now().UTC()
	f.attempts[ownerID] = append([]TechPrepAttemptDTO{attempt}, f.attempts[ownerID]...)
	best := 0
	count := 0
	for _, a := range f.attempts[ownerID] {
		if a.SkillID != attempt.SkillID {
			continue
		}
		count++
		if p := scorePercent(a.Score, a.Total); p > best {
			best = p
		}
	}
	if f.skills[ownerID] == nil {
		f.skills[ownerID] = map[string]TechPrepSkillStateDTO{}
	}
	cur := f.skills[ownerID][attempt.SkillID]
	cur.SkillID = attempt.SkillID
	pct := scorePercent(attempt.Score, attempt.Total)
	if cur.Mastery != techPrepMasteryMastered {
		if attempt.Mode == techPrepModeQuiz && pct >= 85 {
			cur.Mastery = techPrepMasteryMastered
		} else if cur.Mastery == "" || cur.Mastery == techPrepMasteryNotStarted {
			cur.Mastery = techPrepMasteryStudying
		}
	}
	if attempt.Mode == techPrepModeFlashcard {
		cur.FlashcardsReviewed += attempt.Total
	} else if attempt.Mode == techPrepModeIncident {
		cur.IncidentsSolved += attempt.Score
	}
	cur.UpdatedAt = attempt.CreatedAt
	f.skills[ownerID][attempt.SkillID] = cur
	ts := attempt.CreatedAt
	return attempt, TechPrepSkillStatsDTO{
		SkillID:        attempt.SkillID,
		AttemptCount:   count,
		BestScorePct:   best,
		LatestScorePct: pct,
		LastAttemptAt:  &ts,
	}, &cur, nil
}

func techPrepHandler(store Store, auth memoryRoomBookAuth) *Handler {
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag"},
		entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagCompanyLoops:    {Key: entitlementkit.FlagCompanyLoops, Kind: "flag"},
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagCompanyLoops},
	}, defs)
	h := NewHandler(store, auth)
	h.applyEntitlementEngine(engine)
	return h
}

func techPrepMux(store Store, auth memoryRoomBookAuth) *http.ServeMux {
	return muxFor(techPrepHandler(store, auth))
}

func muxFor(h *Handler) *http.ServeMux {
	m := http.NewServeMux()
	h.Register(m)
	return m
}

func TestTechPrepStateAndMutationFlow(t *testing.T) {
	store := newFakeTechPrepStore()
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	mux := techPrepMux(store, pro)

	// 1. Save category order & Study Pack cart
	profBody := `{"categoryOrder":["frontend","backend"],"studyPackItems":[{"id":"skill:react","skillId":"react","kind":"skill","label":"React"}]}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/learning/tech-prep/profile", bytes.NewBufferString(profBody)))
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT profile status=%d body=%s", rec.Code, rec.Body.String())
	}

	// 2. Save skill mastery & star
	skillBody := `{"mastery":"mastered","starred":true,"flashcardsReviewed":5,"incidentsSolved":1,"notes":"Watch closure traps"}`
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/learning/tech-prep/skills/react", bytes.NewBufferString(skillBody)))
	if rec.Code != http.StatusOK {
		t.Fatalf("PUT skill status=%d body=%s", rec.Code, rec.Body.String())
	}

	// 3. Record Pro incident drill attempt & quiz attempt (auto-advancing mastery)
	attBody := `{"skillId":"react","mode":"incident","score":2,"total":2,"durationSeconds":95}`
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/attempts", bytes.NewBufferString(attBody)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST attempt status=%d body=%s", rec.Code, rec.Body.String())
	}
	var attResp TechPrepAttemptResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &attResp); err != nil {
		t.Fatalf("decode attempt response: %v", err)
	}
	if attResp.Skill == nil || attResp.Skill.IncidentsSolved != 3 {
		t.Fatalf("expected updated skill incidentsSolved=3, got %+v", attResp.Skill)
	}

	quizBody := `{"skillId":"typescript","mode":"quiz","score":3,"total":3,"durationSeconds":42}`
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/attempts", bytes.NewBufferString(quizBody)))
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST quiz attempt status=%d body=%s", rec.Code, rec.Body.String())
	}
	var quizResp TechPrepAttemptResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &quizResp); err != nil {
		t.Fatalf("decode quiz response: %v", err)
	}
	if quizResp.Skill == nil || quizResp.Skill.Mastery != techPrepMasteryMastered {
		t.Fatalf("expected 100%% quiz to mark skill mastered, got %+v", quizResp.Skill)
	}

	// 4. Read full state back
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/tech-prep/state", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET state status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got TechPrepStateResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode state: %v", err)
	}
	if len(got.Profile.CategoryOrder) != 2 || len(got.Profile.StudyPackItems) != 1 {
		t.Fatalf("unexpected profile: %+v", got.Profile)
	}
	if len(got.Skills) != 2 {
		t.Fatalf("unexpected skills: %+v", got.Skills)
	}
	if got.StatsBySkill["react"].BestScorePct != 100 || got.StatsBySkill["react"].AttemptCount != 1 {
		t.Fatalf("unexpected stats: %+v", got.StatsBySkill)
	}
}

func TestTechPrepProAttemptModesRequirePremiumContent(t *testing.T) {
	store := newFakeTechPrepStore()
	free := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", PlanID: "free",
	}}
	mux := techPrepMux(store, free)

	// Quiz attempt succeeds on handler check (route entitlement guard runs in app router),
	// whereas timed_drill & incident are rejected with 403 for non-premium viewers.
	for _, mode := range []string{"timed_drill", "incident"} {
		body := `{"skillId":"react","mode":"` + mode + `","score":1,"total":1,"durationSeconds":45}`
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/attempts", bytes.NewBufferString(body)))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("mode %s for free user: status=%d want 403 body=%s", mode, rec.Code, rec.Body.String())
		}
	}
}

func TestTechPrepValidationRejectsBadPayloads(t *testing.T) {
	store := newFakeTechPrepStore()
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	mux := techPrepMux(store, pro)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/learning/tech-prep/skills/react", bytes.NewBufferString(`{"mastery":"invalid"}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid mastery status=%d want 400", rec.Code)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/attempts", bytes.NewBufferString(`{"skillId":"react","mode":"quiz","score":5,"total":3}`)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("score > total status=%d want 400", rec.Code)
	}
}

func TestToggleTechPrepQuestionSyncsPracticedIDs(t *testing.T) {
	store := newFakeTechPrepStore()
	pro := memoryRoomBookAuth{profile: &identitykit.Profile{
		ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active",
	}}
	mux := techPrepMux(store, pro)

	body := `{"skillId":"postgresql","questionId":"postgresql-mvcc-vacuum-core","practiced":true}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/questions", bytes.NewBufferString(body)))
	if rec.Code != http.StatusOK {
		t.Fatalf("POST toggle on status=%d body=%s", rec.Code, rec.Body.String())
	}
	var res TechPrepSkillResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if res.Skill.Mastery != techPrepMasteryStudying || len(res.Skill.PracticedQuestionIDs) != 1 {
		t.Fatalf("unexpected skill after mark practiced: %+v", res.Skill)
	}

	off := `{"skillId":"postgresql","questionId":"postgresql-mvcc-vacuum-core","practiced":false}`
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/tech-prep/questions", bytes.NewBufferString(off)))
	if rec.Code != http.StatusOK {
		t.Fatalf("POST toggle off status=%d body=%s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("decode off: %v", err)
	}
	if len(res.Skill.PracticedQuestionIDs) != 0 {
		t.Fatalf("expected empty practiced list after toggle off, got %+v", res.Skill.PracticedQuestionIDs)
	}
}
