package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryLanguageProgressTestStore struct {
	Store
	rows     map[string]MemoryLanguageProgressDTO
	putCalls int
}

func memoryLanguageProgressKey(ownerID, version string) string { return ownerID + ":" + version }

func (s *memoryLanguageProgressTestStore) GetMemoryLanguageProgress(
	_ context.Context,
	ownerID string,
	version string,
) (MemoryLanguageProgressDTO, bool, error) {
	row, ok := s.rows[memoryLanguageProgressKey(ownerID, version)]
	row.CompletedQuestionIDs = append([]string(nil), row.CompletedQuestionIDs...)
	return row, ok, nil
}

func (s *memoryLanguageProgressTestStore) UpsertMemoryLanguageProgress(
	_ context.Context,
	ownerID string,
	progress MemoryLanguageProgressDTO,
	expectedRevision int64,
) (MemoryLanguageProgressDTO, error) {
	key := memoryLanguageProgressKey(ownerID, progress.Version)
	current, found := s.rows[key]
	if (!found && expectedRevision != 0) || (found && current.Revision != expectedRevision) {
		return MemoryLanguageProgressDTO{}, ErrMemoryLanguageProgressConflict
	}
	s.putCalls++
	progress.Revision = current.Revision + 1
	now := time.Date(2026, 8, 26, 12, 0, 0, 0, time.UTC)
	progress.UpdatedAt = &now
	if s.rows == nil {
		s.rows = map[string]MemoryLanguageProgressDTO{}
	}
	s.rows[key] = progress
	return progress, nil
}

func serveMemoryLanguageProgress(
	store *memoryLanguageProgressTestStore,
	viewer *identitykit.Profile,
	method string,
	path string,
	body string,
) *httptest.ResponseRecorder {
	h := NewHandler(store, gradeTestAuth{profile: viewer})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

func TestMemoryLanguageProgressIsIncludedForEverySignedInRole(t *testing.T) {
	for _, viewer := range []*identitykit.Profile{
		{ID: "free", PlanID: "free", SubscriptionStatus: "none"},
		{ID: "pro", PlanID: "pro", SubscriptionStatus: "active"},
		{ID: "admin", IsAdmin: true},
	} {
		t.Run(viewer.ID, func(t *testing.T) {
			store := &memoryLanguageProgressTestStore{}
			rec := serveMemoryLanguageProgress(
				store, viewer, http.MethodPut, "/api/learning/memory-language-progress",
				`{"version":"v2.2","completedQuestionIds":["gigabyte-ripples"],"revision":0}`,
			)
			if rec.Code != http.StatusOK || store.putCalls != 1 {
				t.Fatalf("status=%d calls=%d body=%s", rec.Code, store.putCalls, rec.Body.String())
			}
		})
	}
}

func TestMemoryLanguageProgressRejectsAnonymousBeforePersistence(t *testing.T) {
	store := &memoryLanguageProgressTestStore{}
	rec := serveMemoryLanguageProgress(
		store, &identitykit.Profile{ID: "guest", IsAnonymous: true},
		http.MethodPut, "/api/learning/memory-language-progress",
		`{"version":"v2.2","completedQuestionIds":["gigabyte-ripples"],"revision":0}`,
	)
	if rec.Code != http.StatusUnauthorized || store.putCalls != 0 {
		t.Fatalf("status=%d calls=%d body=%s", rec.Code, store.putCalls, rec.Body.String())
	}
}

func TestMemoryLanguageProgressAcceptsOnlyThePublishedCourseManifest(t *testing.T) {
	if len(memoryLanguageQuestionIDs) != maxMemoryLanguageCompletedQuestions {
		t.Fatalf("question manifest has %d ids, want %d", len(memoryLanguageQuestionIDs), maxMemoryLanguageCompletedQuestions)
	}
	store := &memoryLanguageProgressTestStore{}
	viewer := &identitykit.Profile{ID: "learner"}
	for name, body := range map[string]string{
		"unknown version":  `{"version":"v3","completedQuestionIds":[],"revision":0}`,
		"unknown question": `{"version":"v2.2","completedQuestionIds":["made-up-question"],"revision":0}`,
	} {
		t.Run(name, func(t *testing.T) {
			rec := serveMemoryLanguageProgress(
				store, viewer, http.MethodPut, "/api/learning/memory-language-progress", body,
			)
			if rec.Code != http.StatusBadRequest || store.putCalls != 0 {
				t.Fatalf("status=%d calls=%d body=%s", rec.Code, store.putCalls, rec.Body.String())
			}
		})
	}
}

func TestMemoryLanguageProgressAddsInferenceChapterToExistingPassport(t *testing.T) {
	completed := make([]string, 0, 100)
	for id := range memoryLanguageQuestionIDs {
		if !strings.HasPrefix(id, "inference-") && !isMemoryLanguageSignalQuestion(id) && !isMemoryLanguageNewQuestion(id) {
			completed = append(completed, id)
		}
	}
	if len(completed) != 100 {
		t.Fatalf("existing passport has %d questions, want 100", len(completed))
	}
	key := memoryLanguageProgressKey("learner", "v2.2")
	store := &memoryLanguageProgressTestStore{rows: map[string]MemoryLanguageProgressDTO{
		key: {Version: "v2.2", CompletedQuestionIDs: completed, Revision: 100},
	}}
	viewer := &identitykit.Profile{ID: "learner"}
	for _, id := range []string{
		"inference-aged-wait", "inference-cache-carrier", "inference-shared-result",
		"inference-lazy-work", "inference-shared-handle", "inference-undo-checkpoint",
		"inference-stale-answer", "inference-circular-wait", "inference-producer-backpressure",
		"inference-idempotent-press", "inference-independent-copy", "inference-consumed-token",
		"inference-pigeonhole-overflow", "inference-signature-collision", "inference-local-recompute",
		"inference-dangling-handle", "inference-saturated-bound", "inference-partial-batch",
		"inference-overlap-correction", "inference-conserved-transfer", "inference-all-results-join",
		"inference-exclusive-access", "inference-order-matters", "inference-fallback-tool",
		"inference-deadline-stop", "inference-propagation-lag",
	} {
		revision := store.rows[key].Revision
		body, err := json.Marshal(memoryLanguageProgressPutBody{
			Version: "v2.2", CompletedQuestionIDs: []string{id}, Revision: &revision,
		})
		if err != nil {
			t.Fatal(err)
		}
		rec := serveMemoryLanguageProgress(store, viewer, http.MethodPut,
			"/api/learning/memory-language-progress", string(body))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", id, rec.Code, rec.Body.String())
		}
	}
	progress := store.rows[key]
	if progress.Version != "v2.2" || len(progress.CompletedQuestionIDs) != 126 || store.putCalls != 26 {
		t.Fatalf("progress=%+v writes=%d", progress, store.putCalls)
	}
}

func isMemoryLanguageSignalQuestion(id string) bool {
	return id == "beacon-big-head" || id == "state-building-from-solved-states" ||
		strings.HasPrefix(id, "difficulty-") || strings.HasPrefix(id, "climb-")
}

func isMemoryLanguageNewQuestion(id string) bool {
	return id == "beacon-shorter-arrival" || id == "modifier-sorting"
}

func TestMemoryLanguageProgressAddsSignalChapterWithoutResettingPassport(t *testing.T) {
	completed := make([]string, 0, 126)
	for id := range memoryLanguageQuestionIDs {
		if !isMemoryLanguageSignalQuestion(id) && !isMemoryLanguageNewQuestion(id) {
			completed = append(completed, id)
		}
	}
	if len(completed) != 126 {
		t.Fatalf("existing passport has %d questions, want 126", len(completed))
	}
	key := memoryLanguageProgressKey("learner", "v2.2")
	store := &memoryLanguageProgressTestStore{rows: map[string]MemoryLanguageProgressDTO{
		key: {Version: "v2.2", CompletedQuestionIDs: completed, Revision: 126},
	}}
	viewer := &identitykit.Profile{ID: "learner"}
	for _, id := range []string{
		"beacon-big-head", "state-building-from-solved-states",
		"difficulty-easy", "difficulty-medium", "difficulty-hard",
		"climb-no-climb", "climb-short-switchback", "climb-one-straight-run",
		"climb-run-with-switchback-landings", "climb-run-doubling-back",
		"climb-stairs-splitting-at-every-landing", "climb-fan-at-every-landing",
	} {
		revision := store.rows[key].Revision
		body, err := json.Marshal(memoryLanguageProgressPutBody{
			Version: "v2.2", CompletedQuestionIDs: []string{id}, Revision: &revision,
		})
		if err != nil {
			t.Fatal(err)
		}
		rec := serveMemoryLanguageProgress(store, viewer, http.MethodPut,
			"/api/learning/memory-language-progress", string(body))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", id, rec.Code, rec.Body.String())
		}
	}
	get := serveMemoryLanguageProgress(store, viewer, http.MethodGet,
		"/api/learning/memory-language-progress?version=v2.2", "")
	var response struct {
		Progress MemoryLanguageProgressDTO `json:"progress"`
	}
	if err := json.Unmarshal(get.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if get.Code != http.StatusOK || len(response.Progress.CompletedQuestionIDs) != 138 ||
		response.Progress.Revision != 138 || store.putCalls != 12 {
		t.Fatalf("status=%d progress=%+v writes=%d", get.Code, response.Progress, store.putCalls)
	}
	for _, id := range completed {
		found := false
		for _, saved := range response.Progress.CompletedQuestionIDs {
			if id == saved {
				found = true
				break
			}
		}
		if !found {
			t.Fatalf("prior completed question %s was lost", id)
		}
	}
}

func TestMemoryLanguageProgressAddsNewRulesToCompletedPassport(t *testing.T) {
	completed := make([]string, 0, 138)
	for id := range memoryLanguageQuestionIDs {
		if !isMemoryLanguageNewQuestion(id) {
			completed = append(completed, id)
		}
	}
	if len(completed) != 138 {
		t.Fatalf("prior passport has %d questions, want 138", len(completed))
	}
	key := memoryLanguageProgressKey("learner", "v2.2")
	store := &memoryLanguageProgressTestStore{rows: map[string]MemoryLanguageProgressDTO{
		key: {Version: "v2.2", CompletedQuestionIDs: completed, Revision: 138},
	}}
	viewer := &identitykit.Profile{ID: "learner"}
	for _, id := range []string{"beacon-shorter-arrival", "modifier-sorting"} {
		revision := store.rows[key].Revision
		body, err := json.Marshal(memoryLanguageProgressPutBody{
			Version: "v2.2", CompletedQuestionIDs: []string{id}, Revision: &revision,
		})
		if err != nil {
			t.Fatal(err)
		}
		rec := serveMemoryLanguageProgress(store, viewer, http.MethodPut,
			"/api/learning/memory-language-progress", string(body))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", id, rec.Code, rec.Body.String())
		}
	}
	progress := store.rows[key]
	if len(progress.CompletedQuestionIDs) != 140 || progress.Revision != 140 || store.putCalls != 2 {
		t.Fatalf("progress=%+v writes=%d", progress, store.putCalls)
	}
}

func TestMemoryLanguageProgressGetDefaultsAndPutUnionsOneQuestion(t *testing.T) {
	store := &memoryLanguageProgressTestStore{}
	viewer := &identitykit.Profile{ID: "learner"}
	get := serveMemoryLanguageProgress(
		store, viewer, http.MethodGet,
		"/api/learning/memory-language-progress?version=v2.2", "",
	)
	if get.Code != http.StatusOK {
		t.Fatalf("get status=%d body=%s", get.Code, get.Body.String())
	}
	var empty struct {
		Progress MemoryLanguageProgressDTO `json:"progress"`
	}
	if err := json.Unmarshal(get.Body.Bytes(), &empty); err != nil {
		t.Fatal(err)
	}
	if empty.Progress.Version != "v2.2" || empty.Progress.Revision != 0 ||
		empty.Progress.CompletedQuestionIDs == nil {
		t.Fatalf("default progress=%+v", empty.Progress)
	}
	put := serveMemoryLanguageProgress(
		store, viewer, http.MethodPut, "/api/learning/memory-language-progress",
		`{"version":"v2.2","completedQuestionIds":["gigabyte-ripples"],"revision":0}`,
	)
	if put.Code != http.StatusOK {
		t.Fatalf("put status=%d body=%s", put.Code, put.Body.String())
	}
	row := store.rows[memoryLanguageProgressKey("learner", "v2.2")]
	if row.Revision != 1 || len(row.CompletedQuestionIDs) != 1 ||
		row.CompletedQuestionIDs[0] != "gigabyte-ripples" {
		t.Fatalf("stored=%+v", row)
	}
}

func TestMemoryLanguageProgressSoftLatchAndRevisionConflict(t *testing.T) {
	store := &memoryLanguageProgressTestStore{}
	viewer := &identitykit.Profile{ID: "learner"}
	tooMany := serveMemoryLanguageProgress(
		store, viewer, http.MethodPut, "/api/learning/memory-language-progress",
		`{"version":"v2.2","completedQuestionIds":["gigabyte-ripples","badger-deep-tunnel"],"revision":0}`,
	)
	if tooMany.Code != http.StatusBadRequest || store.putCalls != 0 {
		t.Fatalf("soft latch status=%d calls=%d body=%s", tooMany.Code, store.putCalls, tooMany.Body.String())
	}
	store.rows = map[string]MemoryLanguageProgressDTO{
		memoryLanguageProgressKey("learner", "v2.2"): {
			Version: "v2.2", CompletedQuestionIDs: []string{"gigabyte-ripples"}, Revision: 2,
		},
	}
	conflict := serveMemoryLanguageProgress(
		store, viewer, http.MethodPut, "/api/learning/memory-language-progress",
		`{"version":"v2.2","completedQuestionIds":["gigabyte-ripples","badger-deep-tunnel"],"revision":1}`,
	)
	if conflict.Code != http.StatusConflict || store.putCalls != 0 {
		t.Fatalf("conflict status=%d calls=%d body=%s", conflict.Code, store.putCalls, conflict.Body.String())
	}
}
