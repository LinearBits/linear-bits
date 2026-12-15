package content

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"golang.org/x/time/rate"
)

type fakePracticeAnswers struct {
	answers []PracticeAnswer
	err     error
}

func (f *fakePracticeAnswers) RecordPracticeAnswer(_ context.Context, _ string, a PracticeAnswer) (bool, error) {
	if f.err != nil {
		return false, f.err
	}
	f.answers = append(f.answers, a)
	return true, nil
}

type storeWithPracticeAnswers struct {
	*stubStore
	PracticeAnswerRecorder
}

func quizProblem() *ContentProblem {
	return &ContentProblem{ID: "two-sum", Title: "Two Sum", Quiz: []ContentQuestion{
		{ID: "q1", Prompt: "Which structure gives O(1) lookups?", Explain: "A hash map trades memory for lookup time.",
			Choices: []ContentChoice{{ID: "c1", Label: "Array"}, {ID: "c2", Label: "Hash map", IsCorrect: true}}},
		{ID: "q-old", Prompt: "Retired", Archived: true,
			Choices: []ContentChoice{{ID: "x", Label: "x", IsCorrect: true}}},
	}}
}

func quizHandler(t *testing.T, viewer *identitykit.Profile, answers PracticeAnswerRecorder, saves bool) *Handler {
	t.Helper()
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	stub := &stubStore{
		courses:       positionalTestCourses(),
		problem:       quizProblem(),
		itemIDsByProb: map[string][]string{"two-sum": {"p1"}},
	}
	var store Store = stub
	if answers != nil {
		store = storeWithPracticeAnswers{stubStore: stub, PracticeAnswerRecorder: answers}
	}
	h := NewHandler(store, stubAuth{profile: viewer})
	h.SetEntitlementEngine(practiceSavingEngine(saves))
	h.SetFreeSet(&stubFreeSet{active: true, ids: []string{"p1"}, tasteCount: 1})
	return h
}

// practiceSavingEngine grants Free members personalization (practice
// history) when saves is set.
func practiceSavingEngine(saves bool) *entitlement.Engine {
	rules := []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
	}
	if saves {
		rules = append(rules, entitlement.GrantRule{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.FlagPersonalization,
		})
	}
	return entitlement.NewMemoryEngine(nil, rules, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag"},
	})
}

func answerQuiz(h *Handler, body string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/content/problems/two-sum/quiz/answer?itemId=p1", strings.NewReader(body)))
	return rec
}

func freeQuizViewer() *identitykit.Profile {
	return &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
}

// C5: the served quiz has no answer key, so the server grades a pick and
// says which choice was right and why, recording the attempt for a learner
// whose plan saves practice.
func TestProblemQuizAnswerGradesOnTheServerAndRecords(t *testing.T) {
	answers := &fakePracticeAnswers{}
	h := quizHandler(t, freeQuizViewer(), answers, true)

	rec := answerQuiz(h, `{"questionId":"q1","choiceId":"c1","attemptId":"quiz-attempt-0001-abcdef","durationMs":4200}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got ProblemQuizAnswerResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	want := ProblemQuizAnswerResponse{ProblemID: "two-sum", QuestionID: "q1", ChoiceID: "c1", Correct: false,
		CorrectChoiceID: "c2", Explanation: "A hash map trades memory for lookup time.", Recorded: true}
	if got != want {
		t.Fatalf("verdict = %+v, want %+v", got, want)
	}
	if len(answers.answers) != 1 {
		t.Fatalf("answers = %+v", answers.answers)
	}
	a := answers.answers[0]
	if a.AttemptID != "quiz-attempt-0001-abcdef" || a.ProblemID != "two-sum" || a.Correct ||
		a.Picked != "Array" || a.Answer != "Hash map" || a.DurationMs == nil || *a.DurationMs != 4200 {
		t.Fatalf("recorded answer = %+v", a)
	}

	right := answerQuiz(h, `{"questionId":"q1","choiceId":"c2"}`)
	if right.Code != http.StatusOK || !strings.Contains(right.Body.String(), `"correct":true`) {
		t.Fatalf("right answer status=%d body=%s", right.Code, right.Body.String())
	}
}

func TestProblemQuizAnswerRefusals(t *testing.T) {
	h := quizHandler(t, freeQuizViewer(), &fakePracticeAnswers{}, true)
	for name, tc := range map[string]struct {
		body string
		want int
	}{
		"unknown question": {`{"questionId":"nope","choiceId":"c1"}`, http.StatusConflict},
		"unknown choice":   {`{"questionId":"q1","choiceId":"nope"}`, http.StatusConflict},
		"archived":         {`{"questionId":"q-old","choiceId":"x"}`, http.StatusConflict},
		"missing":          {`{"questionId":"q1"}`, http.StatusBadRequest},
		"unknown field":    {`{"questionId":"q1","choiceId":"c1","isCorrect":true}`, http.StatusBadRequest},
		"short attempt id": {`{"questionId":"q1","choiceId":"c1","attemptId":"abc"}`, http.StatusBadRequest},
	} {
		if rec := answerQuiz(h, tc.body); rec.Code != tc.want {
			t.Errorf("%s: status=%d body=%s, want %d", name, rec.Code, rec.Body.String(), tc.want)
		}
	}
	guest := quizHandler(t, nil, &fakePracticeAnswers{}, true)
	if rec := answerQuiz(guest, `{"questionId":"q1","choiceId":"c1"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d", rec.Code)
	}
}

// A plan that does not save practice is graded but not recorded; a recorder
// that fails is a 503, not a verdict the learner thinks was saved.
func TestProblemQuizAnswerRecordsOnlyWhenPracticeIsSaved(t *testing.T) {
	answers := &fakePracticeAnswers{}
	h := quizHandler(t, freeQuizViewer(), answers, false)
	rec := answerQuiz(h, `{"questionId":"q1","choiceId":"c2"}`)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"recorded":false`) || len(answers.answers) != 0 {
		t.Fatalf("status=%d body=%s answers=%v", rec.Code, rec.Body.String(), answers.answers)
	}
	failing := quizHandler(t, freeQuizViewer(), &fakePracticeAnswers{err: errors.New("db down")}, true)
	if rec := answerQuiz(failing, `{"questionId":"q1","choiceId":"c2"}`); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("failing recorder status=%d", rec.Code)
	}
}

func TestProblemQuizAnswerIsRateLimited(t *testing.T) {
	viewer := freeQuizViewer()
	h := quizHandler(t, viewer, nil, true)
	limiter := newQuizAnswerLimiter()
	limiter.entries[viewer.ID] = &quizAnswerLimiterEntry{lim: rate.NewLimiter(0, 0), lastSeen: time.Now()}
	limiter.lastSweep = time.Now()
	req := httptest.NewRequest(http.MethodPost, "/api/content/problems/two-sum/quiz/answer",
		strings.NewReader(`{"questionId":"q1","choiceId":"c2"}`))
	req.SetPathValue("id", "two-sum")
	rec := httptest.NewRecorder()
	h.handleProblemQuizAnswer(rec, req, limiter)
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") == "" {
		t.Fatalf("status=%d headers=%v", rec.Code, rec.Header())
	}
}

// The paywall is the problem page's: a Pro-course problem's quiz is not graded
// for a Free member, and the answer key never leaves the server.
func TestProblemQuizAnswerHonoursTheProblemPaywall(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
	}
	h := NewHandler(&stubStore{
		courses: courses, problem: quizProblem(),
		itemIDsByProb: map[string][]string{"two-sum": {"in-pro"}},
	}, stubAuth{profile: freeQuizViewer()})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true}},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		},
	))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/content/problems/two-sum/quiz/answer",
		strings.NewReader(`{"questionId":"q1","choiceId":"c1"}`)))
	if rec.Code != http.StatusPaymentRequired || strings.Contains(rec.Body.String(), "c2") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}
