package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
	"time"

	embeddeddb "github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
)

// checkpointItemRepo hands one published item to the real grade-key loader, so
// these tests grade against the key content derives rather than a hand-written
// stub.
type checkpointItemRepo struct{ item *content.ContentItem }

func (r checkpointItemRepo) PublicContentItemByID(context.Context, string) (*content.ContentItem, error) {
	return r.item, nil
}

// authoredQuizBody is a checkpoint as the seed authors it: no choice ids, the
// right answer first.
const authoredQuizBody = `{"kind":"checkpoint","questions":[
	{"id":"q1","prompt":"first?","choices":[{"label":"right 1","isCorrect":true},{"label":"wrong 1a","isCorrect":false},{"label":"wrong 1b","isCorrect":false}]},
	{"id":"q2","prompt":"second?","choices":[{"label":"right 2","isCorrect":true},{"label":"wrong 2a","isCorrect":false},{"label":"wrong 2b","isCorrect":false}]}
]}`

func publishedQuizForGrading(body string) *content.ContentItem {
	at := time.Date(2026, time.October, 1, 12, 0, 0, 0, time.UTC)
	return &content.ContentItem{
		ID: "cp-1", CourseID: "arrays", Kind: "quiz", Title: "Checkpoint", ContentVersion: "1.0.0",
		Published: true, PublishedAt: &at, LessonBody: json.RawMessage(body),
	}
}

// realKeyHandler grades checkpoint cp-1 with the key derived from the authored
// body, and returns that key so tests can read the ids it expects.
func realKeyHandler(t *testing.T, store Store) (*Handler, *CheckpointGradeKey) {
	t.Helper()
	bridge := ContentGradeKeyBridge{Loader: content.NewGradeKeyLoader(checkpointItemRepo{publishedQuizForGrading(authoredQuizBody)})}
	h := openEvidence(NewHandler(store, gradeTestAuth{profile: entitledLearner("learner-1")}))
	h.SetCheckpointGradeKeyLoader(bridge)
	key, err := bridge.LoadPublishedGradeKey(context.Background(), entitledLearner("learner-1"), "cp-1")
	if err != nil || key == nil {
		t.Fatalf("grade key = %+v, %v", key, err)
	}
	return h, key
}

func postGradeBody(h *Handler, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/learning/grade-checkpoint", strings.NewReader(body))
	rec := httptest.NewRecorder()
	h.handleGradeCheckpoint(rec, req)
	return rec
}

// The answer-recovery fix changed how choices are named. A client that fetched
// the checkpoint before the change still holds `<questionId>#<index>` ids and
// the bare content version. Its answers are not wrong answers: the checkpoint
// they were made against no longer exists, so the grader must say so and leave
// the learner's record alone.
func TestGradeCheckpointRefusesAPayloadServedBeforeOpaqueChoiceIDs(t *testing.T) {
	store := &gradeTestStore{}
	h, key := realKeyHandler(t, store)
	if key.ContentVersion == "1.0.0" {
		t.Fatalf("the served content version %q did not change with the id scheme", key.ContentVersion)
	}

	rec := postGradeBody(h, `{"checkpointId":"cp-1","expectedContentVersion":"1.0.0","answers":{"q1":"q1#0","q2":"q2#0"}}`)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "This checkpoint changed") {
		t.Fatalf("stale payload got %d %s; want the existing content-changed conflict", rec.Code, rec.Body.String())
	}
	if len(store.rows) != 0 {
		t.Fatalf("a refused stale payload still recorded an attempt: %+v", store.rows)
	}
}

// The web client never sends expectedContentVersion, so for it the version
// marker alone cannot catch a tab that was open across the deploy. An id the
// checkpoint does not offer is just as clearly a stale payload.
func TestGradeCheckpointRefusesUnknownChoiceIDsFromClientsThatSendNoVersion(t *testing.T) {
	store := &gradeTestStore{rows: []AssessmentResultDTO{{
		CheckpointID: "cp-1", BestPct: 50, Attempts: 1, CorrectQuestionIds: []string{"q1"},
	}}}
	h, key := realKeyHandler(t, store)

	for name, answers := range map[string]string{
		"old positional ids":         `{"q1":"q1#0","q2":"q2#0"}`,
		"one stale id among real":    fmt.Sprintf(`{"q1":%q,"q2":"q2#0"}`, key.CorrectChoiceByQuestion["q1"]),
		"surrounding whitespace too": fmt.Sprintf(`{"q1":%q,"q2":"  q2#0 "}`, key.CorrectChoiceByQuestion["q1"]),
	} {
		t.Run(name, func(t *testing.T) {
			rec := postGradeBody(h, `{"checkpointId":"cp-1","answers":`+answers+`}`)
			if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "This checkpoint changed") {
				t.Fatalf("got %d %s; want the content-changed conflict", rec.Code, rec.Body.String())
			}
		})
	}
	// Nothing was recorded, and the credit earned before the refusals survived:
	// grading the stale ids as wrong would have erased the q1 credit.
	if len(store.rows) != 1 || store.rows[0].Attempts != 1 || store.rows[0].BestPct != 50 ||
		len(store.rows[0].CorrectQuestionIds) != 1 || store.rows[0].CorrectQuestionIds[0] != "q1" {
		t.Fatalf("refused attempts changed the stored record: %+v", store.rows)
	}

	// Refusals do not spend the cooldown either: the reloaded checkpoint's
	// attempt goes straight through.
	reloaded, _ := json.Marshal(gradeCheckpointBody{CheckpointID: "cp-1", Answers: key.CorrectChoiceByQuestion})
	if rec := postGradeBody(h, string(reloaded)); rec.Code != http.StatusOK {
		t.Fatalf("attempt after the refusals got %d %s", rec.Code, rec.Body.String())
	}
}

func TestGradeCheckpointGradesTheServedChoiceIDs(t *testing.T) {
	store := &gradeTestStore{}
	h, key := realKeyHandler(t, store)
	h.gradeCooldown = 0

	// A real but wrong choice is a graded wrong answer, not a stale payload.
	wrong := map[string]string{}
	for qid, correct := range key.CorrectChoiceByQuestion {
		for _, id := range key.ChoiceIDsByQuestion[qid] {
			if id != correct {
				wrong[qid] = id
				break
			}
		}
	}
	wrongBody, _ := json.Marshal(gradeCheckpointBody{CheckpointID: "cp-1", Answers: wrong, ExpectedContentVersion: &key.ContentVersion})
	if rec := postGradeBody(h, string(wrongBody)); rec.Code != http.StatusOK {
		t.Fatalf("served-but-wrong ids got %d %s", rec.Code, rec.Body.String())
	}
	if len(store.rows) != 1 || store.rows[0].BestPct != 0 || store.rows[0].Attempts != 1 {
		t.Fatalf("wrong attempt = %+v", store.rows)
	}

	rightBody, _ := json.Marshal(gradeCheckpointBody{CheckpointID: "cp-1", Answers: key.CorrectChoiceByQuestion, ExpectedContentVersion: &key.ContentVersion})
	rec := postGradeBody(h, string(rightBody))
	if rec.Code != http.StatusOK {
		t.Fatalf("served ids got %d %s", rec.Code, rec.Body.String())
	}
	var graded gradeCheckpointResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &graded); err != nil {
		t.Fatal(err)
	}
	if !graded.Passed || graded.Correct != 2 || graded.Attempts != 2 || graded.ContentVersion != key.ContentVersion {
		t.Fatalf("graded = %+v", graded)
	}
}

// The coach is grounded on the quiz body and the learner steers it with their
// own prompt. Handing it the authored choice order hands over the answer
// position that the public endpoints no longer reveal.
func TestLearningAIGroundingListsQuizChoicesLikeTheItemEndpoint(t *testing.T) {
	var questions []string
	for i := 0; i < 40; i++ {
		questions = append(questions, fmt.Sprintf(
			`{"id":"q%d","prompt":"p%d","choices":[{"label":"right %d","isCorrect":true},{"label":"wrong a %d","isCorrect":false},{"label":"wrong b %d","isCorrect":false},{"label":"wrong c %d","isCorrect":false}]}`,
			i, i, i, i, i, i))
	}
	item := publishedQuizForGrading(`{"kind":"checkpoint","questions":[` + strings.Join(questions, ",") + `]}`)

	type quizBody struct {
		Questions []struct {
			Choices []struct {
				ID    string `json:"id"`
				Label string `json:"label"`
			} `json:"choices"`
		} `json:"questions"`
	}
	var grounded struct {
		LessonBody quizBody `json:"lessonBody"`
	}
	if err := json.Unmarshal([]byte(learningAIGrounding(item).Text), &grounded); err != nil {
		t.Fatal(err)
	}
	var public quizBody
	if err := json.Unmarshal(content.PublicLessonBody(item), &public); err != nil {
		t.Fatal(err)
	}
	if len(grounded.LessonBody.Questions) != 40 || len(public.Questions) != 40 {
		t.Fatalf("questions: grounding %d, item endpoint %d", len(grounded.LessonBody.Questions), len(public.Questions))
	}

	authoredFirst := 0
	for qi, q := range public.Questions {
		got := grounded.LessonBody.Questions[qi]
		for ci, c := range q.Choices {
			if got.Choices[ci] != c {
				t.Fatalf("question %d choice %d: grounding has %+v, item endpoint has %+v", qi, ci, got.Choices[ci], c)
			}
		}
		if strings.HasPrefix(got.Choices[0].Label, "right ") {
			authoredFirst++
		}
	}
	if authoredFirst > 20 {
		t.Fatalf("the coach is told the right answer first for %d of 40 questions", authoredFirst)
	}
}

// seededQuizRow matches a quiz row of the items insert in the embedded content
// seed: id, course, ..., content_version, pass_pct, then the lesson_body jsonb
// literal that ends the row.
var seededQuizRow = regexp.MustCompile(`^  \('([^']+)', '([^']+)', .*, 'quiz', .*'([^']*)', 100, '(\{"kind".*)'::jsonb, `)

// seededQuizzesForGrading lists those rows as the published items the API serves.
func seededQuizzesForGrading(t *testing.T) []*content.ContentItem {
	t.Helper()
	var items []*content.ContentItem
	for _, line := range strings.Split(string(embeddeddb.ContentSeedSQL), "\n") {
		if !strings.HasPrefix(line, "  ('") || !strings.Contains(line, ", 'quiz', ") {
			continue
		}
		m := seededQuizRow.FindStringSubmatch(line)
		if m == nil {
			t.Fatalf("unrecognised quiz row in the content seed: %.120s", line)
		}
		item := publishedQuizForGrading(strings.ReplaceAll(m[4], "''", "'"))
		item.ID, item.CourseID, item.ContentVersion = m[1], m[2], m[3]
		items = append(items, item)
	}
	if len(items) < 40 {
		t.Fatalf("content seed has %d quiz rows; expected the full checkpoint set", len(items))
	}
	return items
}

// TestSeededCheckpointsCannotBePassedByPositionAtTheGrader replays the original
// exploit against the real grader over every seeded checkpoint: the seeded
// authors put the right answer first and ids were `<questionId>#<index>`, so
// the first listed choice, or a forged `<questionId>#0`, passed every
// checkpoint on the first attempt.
func TestSeededCheckpointsCannotBePassedByPositionAtTheGrader(t *testing.T) {
	var honestPasses, firstListedPasses, forgedRefusals, firstListedRight, questions int
	for _, item := range seededQuizzesForGrading(t) {
		bridge := ContentGradeKeyBridge{Loader: content.NewGradeKeyLoader(checkpointItemRepo{item})}
		key, err := bridge.LoadPublishedGradeKey(context.Background(), entitledLearner("learner-1"), item.ID)
		if err != nil || key == nil {
			t.Fatalf("%s: grade key = %+v, %v", item.ID, key, err)
		}
		newGrader := func() *Handler {
			h := openEvidence(NewHandler(&gradeTestStore{}, gradeTestAuth{profile: entitledLearner("learner-1")}))
			h.SetCheckpointGradeKeyLoader(bridge)
			h.gradeCooldown = 0
			return h
		}
		grade := func(answers map[string]string) (int, gradeCheckpointResponse) {
			body, _ := json.Marshal(gradeCheckpointBody{CheckpointID: item.ID, Answers: answers, ExpectedContentVersion: &key.ContentVersion})
			rec := postGradeBody(newGrader(), string(body))
			var out gradeCheckpointResponse
			_ = json.Unmarshal(rec.Body.Bytes(), &out)
			return rec.Code, out
		}

		// The learner who reads the checkpoint and answers it correctly passes.
		if code, out := grade(key.CorrectChoiceByQuestion); code != http.StatusOK || !out.Passed {
			t.Errorf("%s: answering from the key got %d %+v", item.ID, code, out)
		} else {
			honestPasses++
		}

		// The attacker who takes the first listed choice of every question.
		first := make(map[string]string, len(key.QuestionIDs))
		forged := make(map[string]string, len(key.QuestionIDs))
		for _, qid := range key.QuestionIDs {
			first[qid] = key.ChoiceIDsByQuestion[qid][0]
			forged[qid] = qid + "#0"
			questions++
			if first[qid] == key.CorrectChoiceByQuestion[qid] {
				firstListedRight++
			}
		}
		if code, out := grade(first); code == http.StatusOK && out.Passed {
			firstListedPasses++
			t.Errorf("%s: the first listed choice of every question passed the checkpoint", item.ID)
		}
		// The attacker who forges the positional id without reading anything.
		if code, _ := grade(forged); code == http.StatusConflict {
			forgedRefusals++
		} else {
			t.Errorf("%s: forged positional ids got %d, want the stale-payload conflict", item.ID, code)
		}
	}
	t.Logf("honest passes=%d first-listed passes=%d (right on %d of %d questions) forged refusals=%d",
		honestPasses, firstListedPasses, firstListedRight, questions, forgedRefusals)
	if honestPasses == 0 || firstListedPasses != 0 {
		t.Fatalf("honest=%d firstListed=%d", honestPasses, firstListedPasses)
	}
}
