package learning

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type guestImportTestAuth struct{}

func (guestImportTestAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "learner-1"}, 0, ""
}

type guestImportCaptureStore struct {
	Store
	called   bool
	imported GuestSnapshot
}

func (s *guestImportCaptureStore) ImportGuestSnapshot(
	_ context.Context,
	_ string,
	snapshot GuestSnapshot,
) (map[string]int, error) {
	s.called = true
	s.imported = snapshot
	return map[string]int{}, nil
}

func (s *guestImportCaptureStore) ListReviews(
	context.Context,
	string,
	int,
) ([]ReviewCardDTO, error) {
	return nil, nil
}

func postGuestImport(body string, store *guestImportCaptureStore) *httptest.ResponseRecorder {
	h := NewHandler(store, guestImportTestAuth{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	return rec
}

func TestGuestImportRejectsOversizedNoteBeforeWriting(t *testing.T) {
	store := &guestImportCaptureStore{}
	body := `{"notes":[{"itemId":"two-sum","kind":"note","body":"` +
		strings.Repeat("x", maxNoteBody+1) + `"}]}`
	rec := postGuestImport(body, store)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.called {
		t.Fatal("oversized note reached the importer")
	}
}

func TestGuestImportRejectsInvalidPersistedFieldsBeforeWriting(t *testing.T) {
	for _, tc := range []struct {
		name string
		body string
	}{
		{"review missing due", `{"reviews":[{"problemId":"two-sum","reps":1}]}`},
		{"note NUL", `{"notes":[{"itemId":"two-sum","kind":"note","body":"bad\u0000body"}]}`},
		{"bookmark missing id", `{"bookmarks":["  "]}`},
		{"enrollment NUL", `{"enrollments":[{"courseId":"bad\u0000course"}]}`},
		{"invalid memory language version", `{"memoryLanguage":{"version":"../v2","completedQuestionIds":[]}}`},
		{"invalid memory language question", `{"memoryLanguage":{"version":"v2.2","completedQuestionIds":["NOT A QUESTION"]}}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &guestImportCaptureStore{}
			rec := postGuestImport(tc.body, store)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
			}
			if store.called {
				t.Fatal("invalid snapshot reached the importer")
			}
		})
	}
}

// A device clock running fast is clamped as on PUT /api/progress and the
// notes PUT; refusing it failed the one-shot import of the whole guest session.
func TestGuestImportClampsFutureClocks(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"notes":[{"itemId":"two-sum","kind":"note","body":"x","updatedAt":"2126-08-07T00:00:00Z"}]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	if len(store.imported.Notes) != 1 || store.imported.Notes[0].UpdatedAt.After(time.Now().Add(time.Minute)) {
		t.Fatalf("imported notes=%+v want one note stamped no later than now", store.imported.Notes)
	}
	var b guestImportBody
	at := time.Date(2126, 8, 7, 0, 0, 0, 0, time.UTC)
	b.Progress = []ProblemProgressDTO{{ProblemID: "two-sum", LastAttemptAt: &at}}
	if code, msg := b.validate(); code != 0 {
		t.Fatalf("validate future progress = %d %s, want accepted", code, msg)
	}
	// validate leaves the clock alone: the idempotency hash is taken after it,
	// and a value read from the clock would make every retry a 409.
	if !b.Progress[0].LastAttemptAt.Equal(at) {
		t.Fatalf("validate moved lastAttemptAt to %s", b.Progress[0].LastAttemptAt)
	}
	b.clampFutureClocks(time.Now().UTC())
	if b.Progress[0].LastAttemptAt.After(time.Now().Add(time.Minute)) {
		t.Fatalf("progress lastAttemptAt kept %s", b.Progress[0].LastAttemptAt)
	}
}

func TestGuestImportRejectsOversizedRequestBeforeWriting(t *testing.T) {
	store := &guestImportCaptureStore{}
	body := `{"notes":[{"itemId":"two-sum","kind":"note","body":"` +
		strings.Repeat("x", maxGuestImportRequestSize) + `"}]}`
	rec := postGuestImport(body, store)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d want 413 body=%s", rec.Code, rec.Body.String())
	}
	if store.called {
		t.Fatal("oversized request reached the importer")
	}
}

// A free-tier signup carries a guest FSRS deck (grading is ungated on every
// surface), and 402ing the review section used to abort the whole batch — the
// account came out with no progress, notes or bookmarks either.
func TestGuestImportKeepsEverySectionWithoutMemorization(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	h.SetEntitlementEngine(memorizationTestEngine())
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"reviews":[{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}],
		"bookmarks":["three-sum"]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if !store.called {
		t.Fatal("guest snapshot never reached the importer")
	}
	if len(store.imported.Reviews) != 1 || len(store.imported.Bookmarks) != 1 {
		t.Fatalf("imported=%+v want the review and bookmark sections", store.imported)
	}
}

func TestGuestImportAdoptsMemoryLanguageProgressForFreeAccount(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"memoryLanguage":{
			"version":"v2.2",
			"completedQuestionIds":["gigabyte-ripples","gigabyte-ripples","badger-deep-tunnel"]
		}
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	progress := store.imported.MemoryLanguage
	if progress == nil || progress.Version != "v2.2" || len(progress.CompletedQuestionIDs) != 2 ||
		progress.CompletedQuestionIDs[0] != "badger-deep-tunnel" ||
		progress.CompletedQuestionIDs[1] != "gigabyte-ripples" {
		t.Fatalf("memory language import=%+v", progress)
	}
}

// A card for a locked problem would be pushed back by every later review sync,
// and PUT /api/reviews 402s the whole batch when one is locked.
type lockedProblemsGate map[string]bool

func (g lockedProblemsGate) ProblemLockedForProfile(
	_ context.Context, _ *identitykit.Profile, problemID string,
) bool {
	return g[problemID]
}

func (g lockedProblemsGate) ProblemsLockedForProfile(
	_ context.Context, _ *identitykit.Profile, problemIDs []string,
) map[string]bool {
	out := make(map[string]bool, len(problemIDs))
	for _, id := range problemIDs {
		out[id] = g[id]
	}
	return out
}

func TestGuestImportDropsReviewsForLockedProblems(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(lockedProblemsGate{"three-sum": true})
	h.SetEntitlementEngine(memorizationTestEngine())
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"reviews":[
			{"problemId":"two-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1},
			{"problemId":"three-sum","due":"2026-01-01T00:00:00Z","intervalDays":1,"reps":1}
		],
		"memoryCards":[
			{"problemId":"two-sum","personal":{"title":"hook","body":"two pointers","updatedAt":"2026-01-01T00:00:00Z"}},
			{"problemId":"three-sum","personal":{"title":"blocked","body":"should drop","updatedAt":"2026-01-01T00:00:00Z"}}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.imported.Reviews) != 1 || store.imported.Reviews[0].ProblemID != "two-sum" {
		t.Fatalf("imported reviews=%+v want only the unlocked card", store.imported.Reviews)
	}
	if len(store.imported.MemoryCards) != 1 || store.imported.MemoryCards[0].ProblemID != "two-sum" {
		t.Fatalf("imported memory cards=%+v want only the unlocked card", store.imported.MemoryCards)
	}
}

func TestGuestImportFiltersLockedItemBoundContinuity(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(memoryRoomItemGateStub{"free-item": true, "premium-item": false})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"notes":[{"itemId":"free-item","body":"ok"},{"itemId":"premium-item","body":"blocked"}],
		"bookmarks":["free-item","premium-item"],
		"problemTags":[{"itemId":"free-item","tags":["next"]},{"itemId":"premium-item","tags":["blocked"]}],
		"enrollments":[{"courseId":"arrays","lastItemId":"premium-item"}],
		"typeAlong":[{"itemId":"free-item","bestProgress":0.8},{"itemId":"premium-item","bestProgress":1}],
		"memoryRoomChoices":[
			{"itemId":"free-item","roomId":"problem","chosenAt":"2026-01-01T00:00:00Z"},
			{"itemId":"premium-item","roomId":"problem","chosenAt":"2026-01-01T00:00:00Z"}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	got := store.imported
	if len(got.Notes) != 1 || got.Notes[0].ItemID != "free-item" ||
		len(got.Bookmarks) != 1 || got.Bookmarks[0] != "free-item" ||
		len(got.ProblemTags) != 1 || got.ProblemTags[0].ItemID != "free-item" ||
		len(got.Enrollments) != 1 || got.Enrollments[0].LastItemID != "" ||
		len(got.TypeAlong) != 1 || got.TypeAlong[0].ItemID != "free-item" ||
		got.TypeAlong[0].BestProgress != 0.8 ||
		len(got.MemoryRoomChoices) != 1 || got.MemoryRoomChoices[0].ItemID != "free-item" {
		t.Fatalf("imported=%+v", got)
	}
}

// readableMarkGate locks "library-item" for practice while leaving it readable,
// the way the Pro library split (migration 306) does for a Free account.
type readableMarkGate struct{ memoryRoomItemGateStub }

func (readableMarkGate) ItemsBarredForProfileIDs(
	_ context.Context, _ *identitykit.Profile, ids []string,
) map[string]bool {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = id != "free-item" && id != "library-item"
	}
	return out
}

func TestGuestImportKeepsMarksOnReadableLockedItems(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(readableMarkGate{memoryRoomItemGateStub{"free-item": true, "library-item": false}})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"notes":[{"itemId":"library-item","body":"practice-locked"}],
		"bookmarks":["free-item","library-item","barred-item"],
		"problemTags":[{"itemId":"library-item","tags":["next"]},{"itemId":"barred-item","tags":["x"]}]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	got := store.imported
	if len(got.Bookmarks) != 2 || got.Bookmarks[0] != "free-item" || got.Bookmarks[1] != "library-item" {
		t.Fatalf("bookmarks=%v want the two readable items", got.Bookmarks)
	}
	if len(got.ProblemTags) != 1 || got.ProblemTags[0].ItemID != "library-item" {
		t.Fatalf("problemTags=%+v want only the readable item", got.ProblemTags)
	}
	if len(got.Notes) != 0 {
		t.Fatalf("notes=%+v want the practice-locked note dropped", got.Notes)
	}
}

func TestGuestImportPassesResumeTimestampsToStorage(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"enrollments":[
			{"courseId":"arrays","lastItemId":"lesson-2","updatedAt":"2026-10-01T00:00:00Z"},
			{"courseId":"graphs","lastItemId":"graphs-1","updatedAt":"2026-10-01T00:00:00Z"}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	got := store.imported.Enrollments
	if len(got) != 2 || got[0].LastItemID != "lesson-2" || got[1].LastItemID != "graphs-1" ||
		got[0].UpdatedAt.Format(time.RFC3339) != "2026-10-01T00:00:00Z" {
		t.Fatalf("unexpected enrollments sent to storage: %+v", got)
	}
}

func TestGuestImportCannotHideOversizedTrailingBody(t *testing.T) {
	store := &guestImportCaptureStore{}
	body := `{}` + strings.Repeat(" ", maxGuestImportRequestSize)
	rec := postGuestImport(body, store)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d want 413 body=%s", rec.Code, rec.Body.String())
	}
	if store.called {
		t.Fatal("request with an oversized trailing body reached the importer")
	}
}

func TestGuestImportRejectsOversizedMemoryCardsBeforeWriting(t *testing.T) {
	store := &guestImportCaptureStore{}
	parts := make([]string, maxProblemMemoryCardsPush+1)
	for i := range parts {
		parts[i] = fmt.Sprintf(
			`{"problemId":"p-%d","personal":{"title":"t","body":"b","updatedAt":"2026-01-01T00:00:00Z"}}`,
			i,
		)
	}
	rec := postGuestImport(`{"memoryCards":[`+strings.Join(parts, ",")+`]}`, store)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.called {
		t.Fatal("oversized memory-card section reached the importer")
	}
}

// One unusable card or room pick must not 400 the whole guest snapshot — the
// sibling PUT endpoints already skip-invalid so a single malformed row cannot
// strand every other section of a signup.
func TestGuestImportSkipsInvalidMemoryCardsAndChoices(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	h.SetProblemGate(openProblemGate{})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{
		"memoryCards":[
			{"problemId":"two-sum","personal":{"title":"hook","body":"two pointers","updatedAt":"2026-01-01T00:00:00Z"}},
			{"problemId":"empty"}
		],
		"memoryRoomChoices":[
			{"itemId":"two-sum","roomId":"problem","chosenAt":"2026-01-01T00:00:00Z"},
			{"itemId":"bad","roomId":"NOT A SLUG","chosenAt":"2026-01-01T00:00:00Z"}
		]
	}`))
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)

	if rec.Code != http.StatusOK || !store.called {
		t.Fatalf("status=%d called=%v body=%s", rec.Code, store.called, rec.Body.String())
	}
	got := store.imported
	if len(got.MemoryCards) != 1 || got.MemoryCards[0].ProblemID != "two-sum" ||
		len(got.MemoryRoomChoices) != 1 || got.MemoryRoomChoices[0].ItemID != "two-sum" {
		t.Fatalf("imported=%+v", got)
	}
}

type guestImportDurableStore struct {
	guestImportCaptureStore
	replays map[string]guestImportReplayEntry
}

func (s *guestImportDurableStore) LookupGuestImportReplay(
	_ context.Context, ownerID, key string,
) (string, map[string]any, bool, error) {
	if s.replays == nil {
		return "", nil, false, nil
	}
	replay, ok := s.replays[ownerID+"\x00"+key]
	if !ok {
		return "", nil, false, nil
	}
	return replay.bodyHash, replay.payload, true, nil
}

func (s *guestImportDurableStore) ImportGuestSnapshotWithReplay(
	ctx context.Context, ownerID string, snapshot GuestSnapshot, key, bodyHash string, payload map[string]any,
) (map[string]int, map[string]any, error) {
	if s.replays == nil {
		s.replays = map[string]guestImportReplayEntry{}
	}
	slot := ownerID + "\x00" + key
	if replay, ok := s.replays[slot]; ok {
		if replay.bodyHash != bodyHash {
			return nil, nil, ErrGuestImportIdempotencyConflict
		}
		return nil, replay.payload, nil
	}
	counts, err := s.ImportGuestSnapshot(ctx, ownerID, snapshot)
	if err != nil {
		return nil, nil, err
	}
	s.replays[slot] = guestImportReplayEntry{bodyHash: bodyHash, payload: payload}
	return counts, nil, nil
}

func TestGuestImportReplaysMatchingIdempotencyKeyAcrossHandlers(t *testing.T) {
	store := &guestImportDurableStore{}
	body := `{"bookmarks":["two-sum"]}`
	first := NewHandler(store, guestImportTestAuth{})
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(body))
	req.Header.Set("Idempotency-Key", "import-key-shared")
	rec := httptest.NewRecorder()
	first.handleGuestImport(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("first status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !store.called {
		t.Fatal("first import did not write")
	}
	store.called = false
	// A second process (new handler, shared durable store) must replay.
	second := NewHandler(store, guestImportTestAuth{})
	replay := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(body))
	replay.Header.Set("Idempotency-Key", "import-key-shared")
	replayRec := httptest.NewRecorder()
	second.handleGuestImport(replayRec, replay)
	if replayRec.Code != http.StatusOK {
		t.Fatalf("replay status=%d body=%s", replayRec.Code, replayRec.Body.String())
	}
	if store.called {
		t.Fatal("matching idempotency key wrote a second time on another handler")
	}

	conflict := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{"bookmarks":["other"]}`))
	conflict.Header.Set("Idempotency-Key", "import-key-shared")
	conflictRec := httptest.NewRecorder()
	second.handleGuestImport(conflictRec, conflict)
	if conflictRec.Code != http.StatusConflict {
		t.Fatalf("conflict status=%d want 409 body=%s", conflictRec.Code, conflictRec.Body.String())
	}
}

func TestGuestImportReplaysMatchingIdempotencyKey(t *testing.T) {
	store := &guestImportCaptureStore{}
	h := NewHandler(store, guestImportTestAuth{})
	body := `{"bookmarks":["two-sum"]}`
	req := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(body))
	req.Header.Set("Idempotency-Key", "import-key-1")
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("first status=%d body=%s", rec.Code, rec.Body.String())
	}
	if !store.called {
		t.Fatal("first import did not write")
	}
	store.called = false
	replay := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(body))
	replay.Header.Set("Idempotency-Key", "import-key-1")
	replayRec := httptest.NewRecorder()
	h.handleGuestImport(replayRec, replay)
	if replayRec.Code != http.StatusOK {
		t.Fatalf("replay status=%d body=%s", replayRec.Code, replayRec.Body.String())
	}
	if store.called {
		t.Fatal("matching idempotency key wrote a second time")
	}

	conflict := httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{"bookmarks":["other"]}`))
	conflict.Header.Set("Idempotency-Key", "import-key-1")
	conflictRec := httptest.NewRecorder()
	h.handleGuestImport(conflictRec, conflict)
	if conflictRec.Code != http.StatusConflict {
		t.Fatalf("conflict status=%d want 409 body=%s", conflictRec.Code, conflictRec.Body.String())
	}
}

func TestGuestImportLocksAndCapsBookmarkAndProblemTagMerges(t *testing.T) {
	var combined strings.Builder
	for _, file := range []string{"guest_import_repository.go", "guest_import_sections_repository.go"} {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		combined.Write(raw)
	}
	src := combined.String()
	for _, required := range []string{
		`lockLearnerSet(ctx, tx, "learner-bookmarks", ownerID)`,
		`lockLearnerSet(ctx, tx, "learner-problem-tags", ownerID)`,
		`len(held)+len(unique) >= maxBookmarks`,
	} {
		if !strings.Contains(src, required) {
			t.Errorf("guest import repository sources missing %q", required)
		}
	}
}
