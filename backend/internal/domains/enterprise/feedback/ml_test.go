package feedback

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/padml"
)

const (
	mlReportA = "aaaaaaaa-0000-4000-8000-000000000001"
	mlReportB = "aaaaaaaa-0000-4000-8000-000000000002"
	mlReportC = "aaaaaaaa-0000-4000-8000-000000000003"
)

// mlStore is a Store with the suggestions' reads.
type mlStore struct {
	stubStore
	texts      map[string]MLText
	candidates []MLText
	textCalls  int
}

func (s *mlStore) MLTexts(_ context.Context, ids []string) ([]MLText, error) {
	s.textCalls++
	var out []MLText
	for _, id := range ids {
		if t, ok := s.texts[id]; ok {
			out = append(out, t)
		}
	}
	return out, nil
}

func (s *mlStore) MLDuplicateCandidates(_ context.Context, id string, _ int) (*MLText, []MLText, error) {
	t, ok := s.texts[id]
	if !ok {
		return nil, nil, nil
	}
	return &t, s.candidates, nil
}

// fakePad answers PredictRaw from per-module functions and records payloads.
type fakePad struct {
	mu       sync.Mutex
	calls    map[string]int
	payloads map[string][]any
	answer   map[string]func(payload any) (json.RawMessage, error)
}

func newFakePad() *fakePad {
	return &fakePad{calls: map[string]int{}, payloads: map[string][]any{}, answer: map[string]func(any) (json.RawMessage, error){}}
}

func (p *fakePad) Available() bool { return true }

func (p *fakePad) PredictRaw(_ context.Context, module string, payload any) (json.RawMessage, error) {
	p.mu.Lock()
	p.calls[module]++
	p.payloads[module] = append(p.payloads[module], payload)
	fn := p.answer[module]
	p.mu.Unlock()
	if fn == nil {
		return nil, &padml.StatusError{Path: "/predict/" + module, Status: http.StatusConflict}
	}
	return fn(payload)
}

func (p *fakePad) count(module string) int {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.calls[module]
}

func supportOperator() *identitykit.Profile {
	return &identitykit.Profile{ID: "33333333-3333-4333-8333-333333333333", AdminRole: identitykit.RoleSupport}
}

func newMLHandler(store Store, pad MLPredictor, who *identitykit.Profile, opts ...HandlerOption) *Handler {
	allOpts := make([]HandlerOption, 0, len(opts)+1)
	if pad != nil {
		allOpts = append(allOpts, WithMLPredictor(pad))
	}
	allOpts = append(allOpts, opts...)
	return NewHandler(store, stubAuth{p: who}, &capturingNotifier{}, allOpts...)
}

func postTriage(t *testing.T, h *Handler, ids ...string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	raw, _ := json.Marshal(map[string]any{"ids": ids})
	rr := serve(t, h, httptest.NewRequest(http.MethodPost, "/api/admin/feedback/ml/triage", strings.NewReader(string(raw))))
	var body map[string]any
	_ = json.Unmarshal(rr.Body.Bytes(), &body)
	return rr, body
}

func twoReports() *mlStore {
	return &mlStore{texts: map[string]MLText{
		mlReportA: {ID: mlReportA, Reference: "FB-AAA", Subject: "Charged twice", Message: "I was charged twice this month", Status: "new"},
		mlReportB: {ID: mlReportB, Reference: "FB-BBB", Subject: "Run button", Message: "Run never finishes", Status: "new"},
		mlReportC: {ID: mlReportC, Reference: "FB-CCC", Subject: "", Message: "", Status: "new"},
	}}
}

type feedbackTriageProfiles struct{}

func (feedbackTriageProfiles) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	return "", false, nil
}
func (feedbackTriageProfiles) IsAIPlatformEligible(context.Context, string) (bool, error) {
	return true, nil
}

func TestMLTriageUsesLLMAndNeverCallsPythonML(t *testing.T) {
	llmCalls := 0
	llm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		llmCalls++
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"results\":[{\"id\":\"` + mlReportA + `\",\"category\":\"billing\",\"confidence\":0.9,\"priority\":\"p1\",\"keywords\":[\"urgent\"],\"sentiment\":{\"label\":\"negative\",\"score\":-0.7}},{\"id\":\"` + mlReportB + `\",\"category\":\"bug\",\"confidence\":0.82,\"priority\":\"p2\",\"keywords\":[\"run\"],\"sentiment\":{\"label\":\"neutral\",\"score\":0.0}}]}"}}]}`))
	}))
	t.Cleanup(llm.Close)
	t.Setenv("OPENAI_BASE_URL", llm.URL)

	store := twoReports()
	pad := newFakePad()
	h := newMLHandler(store, pad, supportOperator(),
		WithAIProvider(feedbackTriageProfiles{}, resumeopenai.NewServerClientWithModel("platform-key", "gpt-4o-mini")),
	)

	rr, body := postTriage(t, h, mlReportA, mlReportB, mlReportC, "not-a-uuid")
	if rr.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("status %d body %s", rr.Code, rr.Body.String())
	}
	if got := rr.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("Cache-Control = %q", got)
	}
	rows := body["rows"].(map[string]any)
	if len(rows) != 2 {
		t.Fatalf("rows = %v, want A and B (C has no text)", rows)
	}
	a := rows[mlReportA].(map[string]any)
	if a["category"] != "billing" || a["priority"] != "p1" {
		t.Fatalf("row A = %v", a)
	}
	if mood := a["sentiment"].(map[string]any); mood["label"] != "negative" {
		t.Fatalf("row A sentiment = %v", mood)
	}
	if pad.count("feedback_triage") != 0 || pad.count("sentiment") != 0 {
		t.Fatalf("Python ML triage/sentiment must never be called: %v", pad.calls)
	}
	if llmCalls != 1 {
		t.Fatalf("llmCalls = %d, want 1", llmCalls)
	}

	// The same page again is served from the cache.
	rr, body = postTriage(t, h, mlReportA, mlReportB)
	if rr.Code != http.StatusOK || len(body["rows"].(map[string]any)) != 2 {
		t.Fatalf("cached page: %d %s", rr.Code, rr.Body.String())
	}
	if llmCalls != 1 {
		t.Fatalf("a cached page called the LLM again: %d", llmCalls)
	}
}

func TestMLTriageUnavailableWithoutAIKeyAndGates(t *testing.T) {
	pad := newFakePad()

	learner := newMLHandler(twoReports(), pad, &identitykit.Profile{ID: "p1"})
	if rr, _ := postTriage(t, learner, mlReportA); rr.Code != http.StatusForbidden {
		t.Fatalf("learner got %d", rr.Code)
	}

	unconfigured := newMLHandler(twoReports(), pad, supportOperator())
	if _, body := postTriage(t, unconfigured, mlReportA); body["available"] != false {
		t.Fatalf("without AI key: %v", body)
	}
	if pad.count("feedback_triage") != 0 || pad.count("sentiment") != 0 {
		t.Fatalf("Python ML called when AI key missing: %v", pad.calls)
	}

	many := make([]string, maxMLTriageIDs+1)
	for i := range many {
		many[i] = strings.Replace(mlReportA, "0001", padNumber(i), 1)
	}
	if rr, _ := postTriage(t, unconfigured, many...); rr.Code != http.StatusBadRequest {
		t.Fatalf("over the cap got %d", rr.Code)
	}
}

func padNumber(i int) string {
	const digits = "0123456789"
	return string([]byte{digits[i/1000%10], digits[i/100%10], digits[i/10%10], digits[i%10]})
}

func TestMLTriageDropsMalformedModelValues(t *testing.T) {
	s, ok := cleanTriage(" bug ", 1.7, "P1", []TriageAlternative{{Category: "", P: 0.2}, {Category: "bug", P: -1}}, []string{"", "crash"})
	if !ok || s.Category != "bug" || s.Confidence != 1 || s.Priority != "p1" {
		t.Fatalf("cleanTriage = %+v %v", s, ok)
	}
	if len(s.Top) != 1 || s.Top[0].P != 0 || len(s.Keywords) != 1 {
		t.Fatalf("top/keywords = %+v", s)
	}
	if _, ok := cleanTriage("", 0.5, "p1", nil, nil); ok {
		t.Fatal("an empty category must not be a suggestion")
	}
	if s, _ := cleanTriage("bug", 0.5, "urgent", nil, nil); s.Priority != "" {
		t.Fatalf("unknown priority kept: %q", s.Priority)
	}
	if _, ok := cleanSentiment(SentimentSuggestion{Label: "angry", Score: -1}); ok {
		t.Fatal("unknown sentiment label kept")
	}
}

func getPossibleDuplicates(t *testing.T, h *Handler, id string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	rr := serve(t, h, httptest.NewRequest(http.MethodGet, "/api/admin/feedback/"+id+"/possible-duplicates", nil))
	var body map[string]any
	_ = json.Unmarshal(rr.Body.Bytes(), &body)
	return rr, body
}

func TestPossibleDuplicatesComparesAgainstEarlierReports(t *testing.T) {
	store := twoReports()
	created := time.Date(2026, 10, 1, 9, 0, 0, 0, time.UTC)
	store.candidates = []MLText{
		{ID: mlReportB, Reference: "FB-BBB", Subject: "Run button", Message: "Run never finishes", Status: "triaged", CreatedAt: created},
		{ID: mlReportC, Reference: "FB-CCC", Subject: "", Message: "", Status: "new"},
		{ID: "aaaaaaaa-0000-4000-8000-000000000004", Reference: "FB-DDD", Subject: "Double charge", Message: "charged twice", Status: "new", CreatedAt: created},
	}
	pad := newFakePad()
	pad.answer["neardup"] = func(payload any) (json.RawMessage, error) {
		texts := payload.(map[string]any)["texts"].([]string)
		if len(texts) != 3 {
			t.Errorf("neardup texts = %v, want the report and two readable candidates", texts)
		}
		// Index 2 is FB-DDD (FB-CCC has no text and was not sent).
		return json.RawMessage(`{"pairs":[{"a":0,"b":2,"similarity":0.82},{"a":1,"b":2,"similarity":0.9},{"a":0,"b":1,"similarity":0.41}],"groups":[]}`), nil
	}
	h := newMLHandler(store, pad, supportOperator())

	rr, body := getPossibleDuplicates(t, h, mlReportA)
	if rr.Code != http.StatusOK || body["available"] != true {
		t.Fatalf("%d %s", rr.Code, rr.Body.String())
	}
	matches := body["matches"].([]any)
	if len(matches) != 2 {
		t.Fatalf("matches = %v", matches)
	}
	first := matches[0].(map[string]any)
	if first["reference"] != "FB-DDD" || first["similarity"] != 0.82 {
		t.Fatalf("best match = %v", first)
	}

	getPossibleDuplicates(t, h, mlReportA)
	if pad.count("neardup") != 1 {
		t.Fatalf("a cached lookup called the pad again: %d", pad.count("neardup"))
	}
}

func TestPossibleDuplicatesSkipsMergedAndClosedReports(t *testing.T) {
	store := twoReports()
	store.candidates = []MLText{{ID: mlReportB, Reference: "FB-BBB", Subject: "Run button", Message: "Run never finishes"}}
	merged := store.texts[mlReportA]
	merged.DuplicateOf = mlReportB
	store.texts[mlReportA] = merged
	closed := store.texts[mlReportB]
	closed.Status = "resolved"
	store.texts[mlReportB] = closed
	pad := newFakePad()
	pad.answer["neardup"] = func(any) (json.RawMessage, error) {
		return json.RawMessage(`{"pairs":[{"a":0,"b":1,"similarity":0.9}],"groups":[[0,1]]}`), nil
	}
	h := newMLHandler(store, pad, supportOperator())

	for _, id := range []string{mlReportA, mlReportB} {
		_, body := getPossibleDuplicates(t, h, id)
		if body["available"] != true || len(body["matches"].([]any)) != 0 {
			t.Fatalf("%s: %v", id, body)
		}
	}
	if pad.count("neardup") != 0 {
		t.Fatal("a merged or closed report reached the model")
	}
	if rr, _ := getPossibleDuplicates(t, h, "aaaaaaaa-0000-4000-8000-00000000ffff"); rr.Code != http.StatusNotFound {
		t.Fatalf("unknown report got %d", rr.Code)
	}
}

func TestPossibleDuplicatesUnavailableWhenModelFails(t *testing.T) {
	store := twoReports()
	store.candidates = []MLText{{ID: mlReportB, Reference: "FB-BBB", Subject: "Run button", Message: "Run never finishes"}}
	pad := newFakePad()
	pad.answer["neardup"] = func(any) (json.RawMessage, error) { return nil, padml.ErrOverloaded }
	h := newMLHandler(store, pad, supportOperator())

	_, body := getPossibleDuplicates(t, h, mlReportA)
	if body["available"] != false || body["reason"] != "model service busy" {
		t.Fatalf("body = %v", body)
	}
}

func TestMLModelTextIsWellFormedAndBounded(t *testing.T) {
	if text := mlModelText("  Subject ", strings.Repeat("é", 10)+"\xff", 9); text != "Subject\né" {
		t.Fatalf("mlModelText = %q", text)
	}
	if text := mlModelText("Subject", "é\xff", 100); text != "Subject\né�" {
		t.Fatalf("invalid UTF-8 kept: %q", text)
	}
	if got := mlModelText("", "  only message ", 100); got != "only message" {
		t.Fatalf("message only = %q", got)
	}
}

func TestTTLCacheEvictsWhenFull(t *testing.T) {
	now := time.Unix(0, 0)
	c := cache.NewTTLCacheWithOptions[string, int](cache.Option{
		MaxEntries: 4,
		Now:        func() time.Time { return now },
	})
	for i := range 10 {
		c.Set(padNumber(i), i, time.Minute)
	}
	if got := c.Len(); got > 4 {
		t.Fatalf("cache grew to %d", got)
	}
	if _, ok := c.Get(padNumber(9)); !ok {
		t.Fatal("the newest entry was evicted")
	}
	now = now.Add(time.Minute)
	if _, ok := c.Get(padNumber(9)); ok {
		t.Fatal("an expired entry was served")
	}
}

func TestMLTriageConcurrentCacheInitAndProviderSwap(t *testing.T) {
	llm := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"results\":[{\"id\":\"` + mlReportA + `\",\"category\":\"bug\",\"confidence\":0.8,\"priority\":\"p2\",\"keywords\":[\"x\"]}]}"}}]}`))
	}))
	t.Cleanup(llm.Close)
	t.Setenv("OPENAI_BASE_URL", llm.URL)

	// Zero-value triage cache exercised concurrently with WithAIProvider.
	h := &Handler{repo: twoReports(), auth: stubAuth{p: supportOperator()}, notifier: &capturingNotifier{}}
	client := resumeopenai.NewServerClientWithModel("platform-key", "gpt-4o-mini")
	docs := []MLText{{ID: mlReportA, Subject: "Crash", Message: "App crashes on open"}}

	var wg sync.WaitGroup
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			WithAIProvider(feedbackTriageProfiles{}, client)(h)
			rows, _ := h.suggestTriageWithLLM(context.Background(), client, docs)
			if len(rows) != 1 {
				t.Errorf("expected 1 triage row, got %d", len(rows))
			}
		}()
	}
	wg.Wait()
}
