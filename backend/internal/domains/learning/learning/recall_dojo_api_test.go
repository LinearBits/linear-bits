package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type recallDojoTestLoader struct {
	pluginID string
	locked   bool
	missing  bool
	err      error
}

func (l *recallDojoTestLoader) LoadPublishedRecallDojoProblem(context.Context, *identitykit.Profile, string) (string, string, *entitlementkit.UnlockHint, error) {
	if l.err != nil {
		return "", "", nil, l.err
	}
	if l.missing {
		return "", "", nil, nil
	}
	if l.locked {
		return "canonical-problem", l.pluginID, &entitlementkit.UnlockHint{Locked: true, Access: entitlementkit.AccessRead}, nil
	}
	return "canonical-problem", l.pluginID, nil, nil
}

type recallDojoTestStore struct {
	Store
	mu        sync.Mutex
	gradeMu   sync.Mutex
	rows      map[string]AssessmentResultDTO
	saves     int
	failSave  bool
	emptySave bool
}

func (s *recallDojoTestStore) WithCheckpointGradeLock(ctx context.Context, _, _ string, fn func(context.Context) error) error {
	s.gradeMu.Lock()
	defer s.gradeMu.Unlock()
	return fn(ctx)
}

func (s *recallDojoTestStore) GetAssessmentForGrade(_ context.Context, owner, id string) (*AssessmentResultDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	row, ok := s.rows[owner+"\x00"+id]
	if !ok {
		return nil, nil
	}
	row.CorrectQuestionIds = slices.Clone(row.CorrectQuestionIds)
	return &row, nil
}

func (s *recallDojoTestStore) ListAssessments(_ context.Context, owner string, _ int) ([]AssessmentResultDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rows := []AssessmentResultDTO{}
	for key, row := range s.rows {
		if strings.HasPrefix(key, owner+"\x00") {
			rows = append(rows, row)
		}
	}
	return rows, nil
}

func (s *recallDojoTestStore) UpsertAssessments(_ context.Context, owner string, rows []AssessmentResultDTO) ([]AssessmentResultDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.failSave {
		return nil, errors.New("test save failed")
	}
	if s.emptySave {
		return nil, nil
	}
	if s.rows == nil {
		s.rows = map[string]AssessmentResultDTO{}
	}
	for _, row := range rows {
		s.rows[owner+"\x00"+row.CheckpointID] = row
		s.saves++
	}
	return rows, nil
}

func recallDojoTestSetup(t *testing.T) (*Handler, *recallDojoTestStore, *recallDojoTestLoader, *RecallDojoDefinition) {
	t.Helper()
	ids := RecallDojoPluginIDs()
	if len(ids) == 0 {
		t.Fatal("empty canonical catalog")
	}
	definition, _ := LookupRecallDojo(ids[0])
	store := &recallDojoTestStore{}
	loader := &recallDojoTestLoader{pluginID: ids[0]}
	h := NewHandler(store, proAuth())
	h.SetEntitlementEngine(tokensPricedEngine())
	h.SetRecallDojoProblemLoader(loader)
	return h, store, loader, definition
}

func freeLearningTestEngine() *entitlement.Engine {
	defs := tokenEntitlementDefs()
	defs[entitlementkit.FlagPersonalization] = entitlement.EntitlementDef{
		Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true,
	}
	rules := append(tokenGrantRules(), entitlement.GrantRule{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
		EntitlementKey: entitlementkit.FlagPersonalization,
	})
	return entitlement.NewMemoryEngine(nil, rules, defs)
}

func callRecallDojo(t *testing.T, h *Handler, method, suffix string, body any) *httptest.ResponseRecorder {
	t.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, "/api/learning/recall-dojo/placement"+suffix, strings.NewReader(string(data))))
	if rec.Header().Get("Cache-Control") != "private, no-store" || rec.Header().Get("Vary") != "Cookie" {
		t.Fatalf("unsafe response cache headers: %v", rec.Header())
	}
	return rec
}

func dojoAnswer(definition *RecallDojoDefinition, index int, option string) recallDojoGradeRequest {
	return recallDojoGradeRequest{ContentVersion: definition.ContentVersion, LevelID: definition.Levels[index].ID, OptionID: option}
}

func TestRecallDojoGETProjectsOnlyPublicFields(t *testing.T) {
	h, store, _, definition := recallDojoTestSetup(t)
	rec := callRecallDojo(t, h, http.MethodGet, "", nil)
	if rec.Code != 200 {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	for _, secret := range []string{`"answerId"`, `"explanation"`, `"correctOptionId"`} {
		if strings.Contains(rec.Body.String(), secret) {
			t.Fatalf("GET leaked %s", secret)
		}
	}
	var payload struct {
		ProblemID      string                  `json:"problemId"`
		GameID         string                  `json:"gameId"`
		ContentVersion string                  `json:"contentVersion"`
		Levels         []recallDojoPublicLevel `json:"levels"`
		Progress       recallDojoProgress      `json:"progress"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.ProblemID != "canonical-problem" || payload.GameID != definition.Descriptor.GameID || payload.ContentVersion != definition.ContentVersion || len(payload.Levels) != 5 || payload.Progress.Completed || len(payload.Progress.CompletedLevelIDs) != 0 || store.saves != 0 {
		t.Fatalf("unexpected GET %+v", payload)
	}
	current, _ := LookupRecallDojo(definition.Descriptor.PluginID)
	if current.Levels[0].AnswerID == "" || current.Levels[0].Explanation == "" {
		t.Fatal("public projection mutated canonical keys")
	}
}

func TestRecallDojoFreePracticeDoesNotSave(t *testing.T) {
	_, store, loader, definition := recallDojoTestSetup(t)
	for _, auth := range []memoryRoomBookAuth{guestAuth(), freeAuth()} {
		h := NewHandler(store, auth)
		h.SetEntitlementEngine(freeLearningTestEngine())
		h.SetRecallDojoProblemLoader(loader)
		get := callRecallDojo(t, h, http.MethodGet, "", nil)
		if get.Code != http.StatusOK || !strings.Contains(get.Body.String(), `"levels":`) {
			t.Fatalf("free dojo unavailable: %d %s", get.Code, get.Body.String())
		}
		grade := callRecallDojo(t, h, http.MethodPost, "/grade",
			dojoAnswer(definition, 0, definition.Levels[0].AnswerID))
		if grade.Code != http.StatusOK || !strings.Contains(grade.Body.String(), `"saved":false`) ||
			!strings.Contains(grade.Body.String(), `"correct":true`) || store.saves != 0 {
			t.Fatalf("free grade persisted or failed: %d %s", grade.Code, grade.Body.String())
		}
		unlock := callRecallDojo(t, h, http.MethodPost, "/unlock", map[string]int{"expected_cost": 0})
		if unlock.Code != http.StatusOK || !strings.Contains(unlock.Body.String(), `"cost":0`) || store.saves != 0 {
			t.Fatalf("free dojo unlock failed or persisted: %d %s", unlock.Code, unlock.Body.String())
		}
	}
}

func TestRecallDojoAccessFailsClosedAndNamesTheCorrectUnlock(t *testing.T) {
	for _, scenario := range []struct {
		name      string
		status    int
		reason    string
		configure func(*Handler, *recallDojoTestLoader)
	}{
		{"guest", 401, "", func(h *Handler, _ *recallDojoTestLoader) { h.auth = guestAuth() }},
		{"missing loader", 503, "", func(h *Handler, _ *recallDojoTestLoader) { h.recallDojoProblems = nil }},
		{"missing engine", 503, "", func(h *Handler, _ *recallDojoTestLoader) { h.engine = nil }},
		{"unpublished", 404, "", func(_ *Handler, l *recallDojoTestLoader) { l.missing = true }},
		{"no authored dojo", 404, "", func(_ *Handler, l *recallDojoTestLoader) { l.pluginID = "not-authored" }},
		{"content outage", 503, "", func(_ *Handler, l *recallDojoTestLoader) { l.err = errors.New("catalog down") }},
		{"problem lock before unlimited", 403, "problem_access_required", func(_ *Handler, l *recallDojoTestLoader) { l.locked = true }},
		{"free account needs dojo", 403, "dojo_access_required", func(h *Handler, _ *recallDojoTestLoader) { h.auth = freeAuth() }},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			h, store, loader, _ := recallDojoTestSetup(t)
			scenario.configure(h, loader)
			for _, suffix := range []string{"", "/grade", "/unlock"} {
				if suffix == "/unlock" && scenario.reason == "dojo_access_required" {
					continue
				}
				method := http.MethodPost
				if suffix == "" {
					method = http.MethodGet
				}
				rec := callRecallDojo(t, h, method, suffix, nil)
				if rec.Code != scenario.status {
					t.Fatalf("%s status=%d body=%s", suffix, rec.Code, rec.Body.String())
				}
				if scenario.reason != "" && !strings.Contains(rec.Body.String(), `"reason":"`+scenario.reason+`"`) {
					t.Fatal(rec.Body.String())
				}
				if strings.Contains(rec.Body.String(), `"levels"`) || store.saves != 0 {
					t.Fatal("denied content or persistence leaked")
				}
			}
		})
	}
}

func TestRecallDojoGrantMustNameTheExactDojo(t *testing.T) {
	for _, scenario := range []struct {
		kind, target string
		status       int
	}{{"dojo", "exact", 200}, {"problem", "exact", 403}, {"dojo", "other", 403}} {
		h, _, _, definition := recallDojoTestSetup(t)
		h.auth = freeAuth()
		target := scenario.target
		if target == "exact" {
			target = definition.Descriptor.GameID
		}
		rules := append(tokenGrantRules(), entitlement.GrantRule{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", ContentRefType: scenario.kind, ContentRefID: target})
		h.engine = entitlement.NewMemoryEngine(nil, rules, tokenEntitlementDefs())
		rec := callRecallDojo(t, h, http.MethodGet, "", nil)
		if rec.Code != scenario.status {
			t.Fatalf("%s/%s status=%d body=%s", scenario.kind, scenario.target, rec.Code, rec.Body.String())
		}
	}
}

func TestRecallDojoGradesOrderedGatesAndAcknowledgesSavedCompletion(t *testing.T) {
	h, store, _, definition := recallDojoTestSetup(t)
	wrong := definition.Levels[0].Options[0].ID
	if wrong == definition.Levels[0].AnswerID {
		wrong = definition.Levels[0].Options[1].ID
	}
	rec := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, wrong))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"correct":false`) || store.saves != 0 {
		t.Fatal(rec.Body.String())
	}
	rec = callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 1, definition.Levels[1].AnswerID))
	if rec.Code != 409 || store.saves != 0 {
		t.Fatal("out-of-order gate was accepted")
	}
	for index, level := range definition.Levels {
		rec = callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, index, level.AnswerID))
		var response struct {
			Correct         bool               `json:"correct"`
			CorrectOptionID string             `json:"correctOptionId"`
			Explanation     string             `json:"explanation"`
			Progress        recallDojoProgress `json:"progress"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil {
			t.Fatal(err)
		}
		if rec.Code != 200 || !response.Correct || response.CorrectOptionID != level.AnswerID || response.Explanation != level.Explanation || len(response.Progress.CompletedLevelIDs) != index+1 || response.Progress.Completed != (index == 4) {
			t.Fatalf("gate %d: %s", index, rec.Body.String())
		}
		if index == 4 && response.Progress.CompletedAt == nil {
			t.Fatal("completion lacks persisted timestamp")
		}
		before := store.saves
		retry := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, index, level.AnswerID))
		if retry.Code != 200 || store.saves != before {
			t.Fatal("correct-answer replay wrote twice")
		}
	}
	if store.saves != 5 {
		t.Fatalf("saved %d gates", store.saves)
	}
	beforeReplay, err := json.Marshal(store.rows)
	if err != nil {
		t.Fatal(err)
	}
	rec = callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, wrong))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"correct":false`) || !strings.Contains(rec.Body.String(), `"completed":true`) {
		t.Fatalf("completed-gate practice failed: %d %s", rec.Code, rec.Body.String())
	}
	afterReplay, err := json.Marshal(store.rows)
	if err != nil {
		t.Fatal(err)
	}
	if store.saves != 5 || string(beforeReplay) != string(afterReplay) {
		t.Fatal("completed-gate practice rewrote saved completion")
	}
	for _, row := range store.rows {
		if row.BestPct != 100 || row.Attempts != 5 || row.PassedAt == nil || !strings.HasPrefix(row.CheckpointID, "recall-dojo:") {
			t.Fatalf("unexpected saved state %+v", row)
		}
	}
	if rec = callRecallDojo(t, h, http.MethodGet, "", nil); rec.Code != 200 || !strings.Contains(rec.Body.String(), `"completed":true`) {
		t.Fatal("completion did not restore")
	}
}

func TestRecallDojoRejectsStaleUnknownAndUnacknowledgedGrades(t *testing.T) {
	h, store, _, definition := recallDojoTestSetup(t)
	for _, scenario := range []struct {
		body   recallDojoGradeRequest
		status int
	}{
		{recallDojoGradeRequest{ContentVersion: "old", LevelID: definition.Levels[0].ID, OptionID: definition.Levels[0].AnswerID}, 409},
		{recallDojoGradeRequest{ContentVersion: definition.ContentVersion, LevelID: "wrong", OptionID: definition.Levels[0].AnswerID}, 400},
		{recallDojoGradeRequest{ContentVersion: definition.ContentVersion, LevelID: definition.Levels[0].ID, OptionID: "wrong"}, 400},
	} {
		rec := callRecallDojo(t, h, http.MethodPost, "/grade", scenario.body)
		if rec.Code != scenario.status || store.saves != 0 {
			t.Fatal(rec.Body.String())
		}
	}
	for _, empty := range []bool{false, true} {
		store.failSave = !empty
		store.emptySave = empty
		rec := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, definition.Levels[0].AnswerID))
		if rec.Code != 503 || strings.Contains(rec.Body.String(), `"correct"`) {
			t.Fatal("failed save exposed successful grade")
		}
	}
	copy := *definition
	copy.ContentVersion = "replacement"
	if recallDojoAssessmentID(&copy) == recallDojoAssessmentID(definition) {
		t.Fatal("content versions share trusted state")
	}
}

func TestRecallDojoConcurrentCorrectReplaysAdvanceOnlyOnce(t *testing.T) {
	h, store, _, definition := recallDojoTestSetup(t)
	var group sync.WaitGroup
	for range 8 {
		group.Add(1)
		go func() {
			defer group.Done()
			rec := callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, definition.Levels[0].AnswerID))
			if rec.Code != 200 {
				t.Errorf("status=%d body=%s", rec.Code, rec.Body.String())
			}
		}()
	}
	group.Wait()
	if store.saves != 1 {
		t.Fatalf("concurrent replays saved %d times", store.saves)
	}
}

func TestRecallDojoUnlockUsesCanonicalTargetAndConfirmedPrice(t *testing.T) {
	h, store, loader, definition := recallDojoTestSetup(t)
	for _, scenario := range []struct {
		body   any
		status int
	}{{map[string]int{"expected_cost": 0}, 200}, {map[string]int{"expected_cost": 5}, 409}, {map[string]int{"expected_cost": -1}, 400}, {map[string]int{}, 400}} {
		rec := callRecallDojo(t, h, http.MethodPost, "/unlock", scenario.body)
		if rec.Code != scenario.status {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
		if rec.Code == 200 && (!strings.Contains(rec.Body.String(), `"target_id":"`+definition.Descriptor.GameID+`"`) || !strings.Contains(rec.Body.String(), `"action_key":"dojo_session"`)) {
			t.Fatal("wrong unlock target")
		}
	}
	loader.locked = true
	if rec := callRecallDojo(t, h, http.MethodPost, "/unlock", map[string]int{"expected_cost": 0}); rec.Code != 403 {
		t.Fatal("revoked problem access did not block spend")
	}
	if store.saves != 0 {
		t.Fatal("unlock wrote learning completion")
	}
}

func TestRecallDojoTrustedCompletionCannotBeForgedByAssessmentSync(t *testing.T) {
	h, store, _, definition := recallDojoTestSetup(t)
	ids := make([]string, 0, len(definition.Levels))
	for _, level := range definition.Levels {
		ids = append(ids, level.ID)
	}
	now := time.Now().UTC()
	body, err := json.Marshal(map[string]any{"results": []AssessmentResultDTO{{CheckpointID: recallDojoAssessmentID(definition), BestPct: 100, Attempts: 5, PassedAt: &now, UpdatedAt: now, CorrectQuestionIds: ids}}})
	if err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/assessments", strings.NewReader(string(body))))
	if rec.Code != 200 || store.saves != 0 {
		t.Fatalf("sync forged dojo evidence: %d %s", rec.Code, rec.Body.String())
	}
	if rec = callRecallDojo(t, h, http.MethodGet, "", nil); rec.Code != 200 || !strings.Contains(rec.Body.String(), `"completedLevelIds":[]`) {
		t.Fatal("forged progress restored")
	}
	if rec = callRecallDojo(t, h, http.MethodPost, "/grade", dojoAnswer(definition, 0, definition.Levels[0].AnswerID)); rec.Code != 200 {
		t.Fatal(rec.Body.String())
	}
	beforeSync, err := json.Marshal(store.rows)
	if err != nil {
		t.Fatal(err)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/assessments", strings.NewReader(string(body))))
	afterSync, err := json.Marshal(store.rows)
	if err != nil {
		t.Fatal(err)
	}
	if rec.Code != 200 || store.saves != 1 || string(beforeSync) != string(afterSync) {
		t.Fatal("generic sync changed existing private dojo progress")
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/assessments", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"results":[]`) {
		t.Fatalf("private dojo state leaked into checkpoints: %s", rec.Body.String())
	}
}

func TestRecallDojoPublicAssessmentProjectionKeepsOnlyCheckpoints(t *testing.T) {
	now := time.Now().UTC()
	rows := []AssessmentResultDTO{
		{CheckpointID: "recall-dojo:internal", BestPct: 100, PassedAt: &now, CorrectQuestionIds: []string{"passed-dojo-gate"}},
		{CheckpointID: "checkpoint", BestPct: 100, PassedAt: &now, CorrectQuestionIds: []string{"answer-key"}},
	}
	public := publicAssessments(rows)
	if len(public) != 1 || public[0].CheckpointID != "checkpoint" || public[0].PassedAt == nil || len(public[0].CorrectQuestionIds) != 0 {
		t.Fatalf("incorrect checkpoint projection: %+v", public)
	}
	if len(rows[0].CorrectQuestionIds) != 1 || len(rows[1].CorrectQuestionIds) != 1 {
		t.Fatal("public projection modified trusted stored state")
	}
}
