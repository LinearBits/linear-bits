package ext_study_journal

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/extcontract"
)

type fakeAuth struct{ viewer *extcontract.Viewer }

func (f fakeAuth) ViewerFromRequest(context.Context, *http.Request) (extcontract.Viewer, int, string) {
	if f.viewer == nil {
		return extcontract.Viewer{}, http.StatusUnauthorized, "missing session"
	}
	return *f.viewer, 0, ""
}

type fakeBus struct {
	problemHandlers []func(context.Context, extcontract.ProblemVerifiedEvent)
	lessonHandlers  []func(context.Context, extcontract.LessonCompletedEvent)
}

func (b *fakeBus) SubscribeProblemVerified(_ string, fn func(context.Context, extcontract.ProblemVerifiedEvent)) {
	b.problemHandlers = append(b.problemHandlers, fn)
}

func (b *fakeBus) SubscribeLessonCompleted(_ string, fn func(context.Context, extcontract.LessonCompletedEvent)) {
	b.lessonHandlers = append(b.lessonHandlers, fn)
}

func (b *fakeBus) emitProblem(ctx context.Context, ev extcontract.ProblemVerifiedEvent) {
	for _, fn := range b.problemHandlers {
		fn(ctx, ev)
	}
}

func (b *fakeBus) emitLesson(ctx context.Context, ev extcontract.LessonCompletedEvent) {
	for _, fn := range b.lessonHandlers {
		fn(ctx, ev)
	}
}

func serveRequest(h *Handler, method, target string, body any) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	var reader *bytes.Reader
	if body != nil {
		raw, _ := json.Marshal(body)
		reader = bytes.NewReader(raw)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, target, reader)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestStudyJournalCRUDAndVerifiedEvent(t *testing.T) {
	bus := &fakeBus{}
	store := NewMemoryStore()
	h := NewHandler(store, fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, bus, func(_ context.Context, key string) bool {
		return key == FeatureFlagKey
	})

	if err := h.CheckHealth(context.Background()); err != nil {
		t.Fatalf("CheckHealth failed: %v", err)
	}

	putRec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/two-sum", map[string]string{
		"takeaway":      "Store complement indices in one pass.",
		"invariantNote": "seen[x] holds indices strictly left of i.",
		"language":      "python",
	})
	if putRec.Code != http.StatusOK {
		t.Fatalf("PUT expected 200, got %d: %s", putRec.Code, putRec.Body.String())
	}

	bus.emitProblem(context.Background(), extcontract.ProblemVerifiedEvent{
		ProfileID: "learner-1",
		ProblemID: "two-sum",
		Language:  "python",
	})

	listRec := serveRequest(h, http.MethodGet, "/api/ext/study-journal/entries?itemId=two-sum", nil)
	if listRec.Code != http.StatusOK {
		t.Fatalf("GET expected 200, got %d", listRec.Code)
	}
	var listBody struct {
		Entries []Entry `json:"entries"`
	}
	if err := json.Unmarshal(listRec.Body.Bytes(), &listBody); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(listBody.Entries) != 1 || listBody.Entries[0].VerifiedSolves != 1 {
		t.Fatalf("unexpected entries: %+v", listBody.Entries)
	}

	delRec := serveRequest(h, http.MethodDelete, "/api/ext/study-journal/entries/two-sum", nil)
	if delRec.Code != http.StatusNoContent {
		t.Fatalf("DELETE expected 204, got %d", delRec.Code)
	}
}

func TestStudyJournalHonorsAuthAndFeatureGate(t *testing.T) {
	unauth := NewHandler(nil, fakeAuth{}, nil, nil)
	if rec := serveRequest(unauth, http.MethodGet, "/api/ext/study-journal/entries", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when signed out, got %d", rec.Code)
	}

	bus := &fakeBus{}
	disabledStore := NewMemoryStore()
	disabled := NewHandler(disabledStore, fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, bus, func(context.Context, string) bool {
		return false
	})
	if rec := serveRequest(disabled, http.MethodGet, "/api/ext/study-journal/entries", nil); rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 when flag disabled, got %d", rec.Code)
	}
	bus.emitProblem(context.Background(), extcontract.ProblemVerifiedEvent{
		ProfileID: "learner-1",
		ProblemID: "two-sum",
		Language:  "go",
	})
	bus.emitLesson(context.Background(), extcontract.LessonCompletedEvent{
		ProfileID: "learner-1",
		LessonID:  "arrays-intro",
	})
	if rows, err := disabledStore.List(context.Background(), "learner-1", ""); err != nil || len(rows) != 0 {
		t.Fatalf("expected 0 rows written while extension flag is disabled, got %d (err=%v)", len(rows), err)
	}
	if disabled.MigrationModule() != "study_journal" || disabled.Migrations() == nil {
		t.Fatal("expected study-journal MigrationProvider contract")
	}
	if rules := disabled.PrivacyTables(); len(rules) != 1 || rules[0].Table != "learn.ext_study_journal_entries" {
		t.Fatalf("unexpected PrivacyTables: %+v", rules)
	}
}

func TestStudyJournalRejectsNulText(t *testing.T) {
	h := NewHandler(NewMemoryStore(), fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, &fakeBus{}, func(context.Context, string) bool {
		return true
	})
	rec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/two-sum", map[string]string{
		"takeaway": "a\x00b",
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for a NUL in the takeaway, got %d", rec.Code)
	}
}

type fakeNotifier struct {
	items []extcontract.NotificationInput
}

func (f *fakeNotifier) Notify(_ context.Context, input extcontract.NotificationInput) error {
	f.items = append(f.items, input)
	return nil
}

func TestStudyJournalSearchAndNotifyCapabilities(t *testing.T) {
	bus := &fakeBus{}
	notifier := &fakeNotifier{}
	h := NewHandler(NewMemoryStore(), fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, bus, func(context.Context, string) bool {
		return true
	})
	h.SetNotifier(notifier)
	if spec := h.NotificationSpec(); spec.Module != "study-journal" || len(spec.Events) != 1 {
		t.Fatalf("unexpected notification spec: %+v", spec)
	}

	bus.emitProblem(context.Background(), extcontract.ProblemVerifiedEvent{
		ProfileID: "learner-1",
		ProblemID: "sliding-window",
		Language:  "go",
	})
	if len(notifier.items) != 1 || notifier.items[0].SourceModule != "study-journal" {
		t.Fatalf("expected reminder notification on first solve without note, got %+v", notifier.items)
	}

	putRec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/sliding-window", map[string]string{
		"takeaway":      "Shrink left pointer while window invalid.",
		"invariantNote": "Window remains valid after inner loop.",
	})
	if putRec.Code != http.StatusOK {
		t.Fatalf("PUT status = %d", putRec.Code)
	}
	hits, err := h.Search(context.Background(), "learner-1", "pointer", 5)
	if err != nil || len(hits) != 1 || hits[0].ID != "sliding-window" {
		t.Fatalf("Search hits = %+v, err=%v", hits, err)
	}
}

func TestStudyJournalSearchWildcardsAreLiteral(t *testing.T) {
	store := NewMemoryStore()
	h := NewHandler(store, fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, &fakeBus{}, func(context.Context, string) bool {
		return true
	})

	putRec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/literal-case", map[string]string{
		"takeaway":      `Contains literal 100%_a\b marker`,
		"invariantNote": "Keep pattern characters literal",
	})
	if putRec.Code != http.StatusOK {
		t.Fatalf("PUT status = %d", putRec.Code)
	}

	otherRec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/wildcard-decoy", map[string]string{
		"takeaway":      "Contains 100xxab without literal underscores or slashes",
		"invariantNote": "Should not match literal wildcard search",
	})
	if otherRec.Code != http.StatusOK {
		t.Fatalf("PUT decoy status = %d", otherRec.Code)
	}

	hits, err := h.Search(context.Background(), "learner-1", `100%_a\b`, 5)
	if err != nil || len(hits) != 1 || hits[0].ID != "literal-case" {
		t.Fatalf("literal wildcard search hits = %+v, err=%v", hits, err)
	}
	// Single-rune queries must return nil to match PostgreSQL SearchEntries behavior.
	shortHits, err := h.Search(context.Background(), "learner-1", "1", 5)
	if err != nil || len(shortHits) != 0 {
		t.Fatalf("single-char search hits = %+v, err=%v, want empty", shortHits, err)
	}
}

func TestStudyJournalAcceptsMaxMultibyteUTF8AndRejectsOversizedBody(t *testing.T) {
	h := NewHandler(NewMemoryStore(), fakeAuth{viewer: &extcontract.Viewer{ID: "learner-1"}}, &fakeBus{}, func(context.Context, string) bool {
		return true
	})

	// 4000 4-byte emoji + 2000 3-byte CJK + 48-byte language exceeds 16 KiB but fits 64 KiB.
	takeaway := strings.Repeat("🚀", maxTakeawayChars)
	invariant := strings.Repeat("中", maxInvariantChars)
	language := strings.Repeat("a", maxLanguageChars)
	rec := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/utf8-max", map[string]string{
		"takeaway":      takeaway,
		"invariantNote": invariant,
		"language":      language,
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for max-length multi-byte UTF-8 entry, got %d: %s", rec.Code, rec.Body.String())
	}

	// Body strictly above maxRequestBytes must still fail with 413.
	tooBig := serveRequest(h, http.MethodPut, "/api/ext/study-journal/entries/too-big", map[string]string{
		"takeaway": strings.Repeat("x", maxRequestBytes+1024),
	})
	if tooBig.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for body exceeding maxRequestBytes, got %d", tooBig.Code)
	}
}
