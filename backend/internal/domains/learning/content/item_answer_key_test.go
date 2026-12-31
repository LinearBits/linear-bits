package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// TestPublicItemStripsQuizAnswerKeys guards the sibling of the checkpoint leak:
// GET /api/content/items/{id} ships the whole lessonBody, so an unredacted body
// hands every checkpoint answer key to any anonymous caller.
func TestPublicItemStripsQuizAnswerKeys(t *testing.T) {
	body := json.RawMessage(`{
		"passPct": 80,
		"questKind": "checkpoint",
		"questions": [{
			"id": "q1",
			"prompt": "Which invariant matters?",
			"explain": "Keep the window valid.",
			"explanation": "Window shrinks from the left.",
			"explanations": {"a": "Correct rationale"},
			"choices": [
				{"id": "a", "label": "Window validity", "isCorrect": true},
				{"id": "b", "label": "Random order", "correct": false}
			]
		}]
	}`)
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: publishedContentItemForTest(&ContentItem{
		ID: "arrays-checkpoint", CourseID: "arrays", Kind: "quiz",
		Title: "Arrays checkpoint", LessonBody: body,
	})}, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/arrays-checkpoint", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	raw := rec.Body.String()
	for _, forbidden := range []string{"isCorrect", `"correct"`, `"explain"`, `"explanation"`, `"explanations"`} {
		if strings.Contains(raw, forbidden) {
			t.Fatalf("public item leaked %s: %s", forbidden, raw)
		}
	}

	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	// Everything that is not an answer key or explanation must survive.
	var payload map[string]any
	if err := json.Unmarshal(got.LessonBody, &payload); err != nil {
		t.Fatalf("lessonBody is not valid json: %v (%s)", err, got.LessonBody)
	}
	questions, _ := payload["questions"].([]any)
	if len(questions) != 1 {
		t.Fatalf("questions = %v", payload["questions"])
	}
	q0, _ := questions[0].(map[string]any)
	if q0["prompt"] != "Which invariant matters?" {
		t.Fatalf("question content lost: %#v", q0)
	}
	choices, _ := q0["choices"].([]any)
	if len(choices) != 2 {
		t.Fatalf("choices = %v", q0["choices"])
	}
	// Choices are listed in a stable order unrelated to how they were authored,
	// so find each one by its authored id; explicit ids are kept verbatim.
	labels := map[string]string{}
	for _, c := range choices {
		choice, _ := c.(map[string]any)
		id, _ := choice["id"].(string)
		label, _ := choice["label"].(string)
		labels[id] = label
	}
	if labels["a"] != "Window validity" || labels["b"] != "Random order" {
		t.Fatalf("choice content lost: %#v", choices)
	}
	if payload["passPct"] == nil || payload["questKind"] != "checkpoint" {
		t.Fatalf("quiz metadata lost: %#v", payload)
	}
}

// TestPublicItemKeepsNonQuizLessonBody makes sure redaction is scoped to quiz
// items and does not rewrite reading bodies.
func TestPublicItemKeepsNonQuizLessonBody(t *testing.T) {
	body := json.RawMessage(`{"blocks":[{"kind":"prose","text":"correct answers explained"}]}`)
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: publishedContentItemForTest(&ContentItem{
		ID: "arrays-intro", CourseID: "arrays", Kind: "reading",
		Title: "Intro", LessonBody: body,
	})}, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/content/items/arrays-intro", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var got ContentItem
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if string(got.LessonBody) != string(body) {
		t.Fatalf("reading lessonBody rewritten: %s", got.LessonBody)
	}
}

// TestPublicItemStripsCaseVariantAnswerKeys: the grader decodes the quiz body
// with encoding/json, which matches keys case-insensitively, so "Correct",
// "IsCorrect" and "Choices" make a valid, publishable checkpoint whose key the
// grader honours. The public redaction must read the body the same way, or the
// item endpoint ships exactly the key the grader scores against.
func TestPublicItemStripsCaseVariantAnswerKeys(t *testing.T) {
	body := json.RawMessage(`{
		"questions": [
			{"id": "q1", "prompt": "Which invariant matters?", "choices": [
				{"label": "Window validity", "Correct": true},
				{"label": "Random order"}
			]},
			{"id": "q2", "prompt": "Which bound holds?", "Choices": [
				{"label": "Linear", "IsCorrect": true, "SortOrder": 0},
				{"label": "Quadratic", "SortOrder": 1}
			]}
		]
	}`)
	item := publishedContentItemForTest(&ContentItem{
		ID: "arrays-checkpoint", CourseID: "arrays", Kind: "quiz",
		Title: "Arrays checkpoint", ContentVersion: "1.0.0", LessonBody: body,
	})
	key, ok := GradeKeyFromItem(copyOfItem(item))
	if !ok || len(key.CorrectChoiceByQuestion) != 2 {
		t.Fatalf("the grader must accept this body and key both questions: ok=%v key=%+v", ok, key)
	}

	var served ContentItem
	if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/items/arrays-checkpoint"), &served); err != nil {
		t.Fatal(err)
	}
	var payload map[string]any
	if err := json.Unmarshal(served.LessonBody, &payload); err != nil {
		t.Fatalf("lessonBody is not valid json: %v (%s)", err, served.LessonBody)
	}
	var walk func(v any)
	walk = func(v any) {
		switch node := v.(type) {
		case map[string]any:
			for k, child := range node {
				for _, answerKey := range []string{"isCorrect", "correct", "correctChoiceId", "correctIndex"} {
					if strings.EqualFold(k, answerKey) {
						t.Fatalf("public item leaked answer key %q: %s", k, served.LessonBody)
					}
				}
				walk(child)
			}
		case []any:
			for _, child := range node {
				walk(child)
			}
		}
	}
	walk(payload)

	questions, _ := payload["questions"].([]any)
	if len(questions) != 2 {
		t.Fatalf("questions = %v", payload["questions"])
	}
	for _, q := range questions {
		question, _ := q.(map[string]any)
		questionID, _ := question["id"].(string)
		var choices []any
		for k, v := range question {
			if strings.EqualFold(k, "choices") {
				choices, _ = v.([]any)
			}
		}
		offered := key.ChoiceIDsByQuestion[questionID]
		if len(choices) != len(offered) {
			t.Fatalf("%s: served %d choices, grader offers %v", questionID, len(choices), offered)
		}
		for pos, c := range choices {
			choice, _ := c.(map[string]any)
			id, _ := choice["id"].(string)
			found := false
			for _, want := range offered {
				found = found || want == id
			}
			if !found {
				t.Fatalf("%s: served choice id %q is not one the grader accepts %v", questionID, id, offered)
			}
			for k, v := range choice {
				if strings.EqualFold(k, "sortOrder") && v != float64(pos) {
					t.Fatalf("%s: choice %q keeps its authored slot %s=%v at position %d", questionID, id, k, v, pos)
				}
			}
		}
	}
}
