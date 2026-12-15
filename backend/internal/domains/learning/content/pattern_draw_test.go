package content

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func patternDrawItem(t *testing.T) *ContentItem {
	t.Helper()
	questions := make([]map[string]any, 48)
	for ordinal := 1; ordinal <= len(questions); ordinal++ {
		questions[ordinal-1] = map[string]any{
			"id":      fmt.Sprintf("stacks-queues-pq-%02d", ordinal),
			"prompt":  fmt.Sprintf("Shape %d variant %d", (ordinal-1)%16, (ordinal-1)/16),
			"explain": "A complete explanation.",
			"choices": []map[string]any{
				{"label": "Right", "correct": true},
				{"label": "Wrong"},
			},
		}
	}
	body, err := json.Marshal(map[string]any{
		"contentVersion": "2",
		"drawCount":      10,
		"questKind":      "pattern",
		"questions":      questions,
	})
	if err != nil {
		t.Fatal(err)
	}
	return publishedContentItemForTest(&ContentItem{
		ID: "stacks-queues-pattern-quest", CourseID: "stacks-queues", Kind: "quiz",
		Title: "Stacks and Queues Pattern Quest", ContentVersion: "2", LessonBody: body,
	})
}

func TestPatternDrawMatchesPublicQuestionsAndServerGradeKey(t *testing.T) {
	item := patternDrawItem(t)
	checkpoint, ok := checkpointFromItem(item)
	if !ok {
		t.Fatal("pattern checkpoint failed to load")
	}
	if !strings.HasSuffix(checkpoint.ContentVersion, "+shapes1") {
		t.Fatalf("draw scheme missing from content version %q", checkpoint.ContentVersion)
	}
	const viewer = "learner-1"
	first := checkpointQuestionOrder(checkpoint, viewer)
	if again := checkpointQuestionOrder(checkpoint, viewer); !reflect.DeepEqual(first, again) {
		t.Fatal("draw changed for the same learner and content version")
	}
	if len(first) != 48 {
		t.Fatalf("ordered %d questions", len(first))
	}
	seenIndices := map[int]bool{}
	for _, index := range first {
		if index < 0 || index >= 48 || seenIndices[index] {
			t.Fatalf("invalid permutation: %v", first)
		}
		seenIndices[index] = true
	}

	public := publicCheckpointForViewer(checkpoint, viewer)
	key, ok := gradeKeyFromItemForViewer(item, viewer)
	if !ok || len(key.DrawQuestionIDs) != 10 {
		t.Fatalf("grade key = %+v ok=%v", key, ok)
	}
	if key.ContentVersion != public.ContentVersion {
		t.Fatalf("served version %q, graded version %q", public.ContentVersion, key.ContentVersion)
	}
	shapes := map[int]bool{}
	for index, id := range key.DrawQuestionIDs {
		question := public.Questions[index]
		if id != question.ID || question.SortOrder != index {
			t.Fatalf("draw %d: grade key %q, public question %+v", index, id, question)
		}
		ordinal, err := strconv.Atoi(id[strings.LastIndex(id, "-pq-")+4:])
		if err != nil {
			t.Fatal(err)
		}
		shape := (ordinal - 1) % 16
		if shapes[shape] {
			t.Fatalf("shape %d repeated in draw %v", shape, key.DrawQuestionIDs)
		}
		shapes[shape] = true
	}
	for _, question := range public.Questions {
		if question.Explain != "" {
			t.Fatalf("explanation leaked for %s", question.ID)
		}
		for _, choice := range question.Choices {
			if choice.IsCorrect {
				t.Fatalf("answer key leaked for %s", question.ID)
			}
		}
	}
	serialized, err := json.Marshal(public.Questions[0])
	if err != nil {
		t.Fatal(err)
	}
	var firstQuestion map[string]any
	if err := json.Unmarshal(serialized, &firstQuestion); err != nil {
		t.Fatal(err)
	}
	if value, exists := firstQuestion["sortOrder"]; !exists || value != float64(0) {
		t.Fatalf("zero question sort order omitted: %s", serialized)
	}
	choices := firstQuestion["choices"].([]any)
	if _, exists := choices[0].(map[string]any)["sortOrder"]; !exists {
		t.Fatalf("zero choice sort order omitted: %s", serialized)
	}
}

func TestPatternDrawUsesAllVariantsAcrossLearners(t *testing.T) {
	item := patternDrawItem(t)
	checkpoint, ok := checkpointFromItem(item)
	if !ok {
		t.Fatal("pattern checkpoint failed to load")
	}
	seen := map[string]bool{}
	for learner := 0; learner < 64; learner++ {
		order := checkpointQuestionOrder(checkpoint, fmt.Sprintf("learner-%d", learner))
		for _, index := range order[:10] {
			seen[checkpoint.Questions[index].ID] = true
		}
	}
	if len(seen) != 48 {
		t.Fatalf("only %d of 48 authored variants appeared across learners", len(seen))
	}
}

func TestPatternCheckpointEndpointDealsTheLearnerGradeDraw(t *testing.T) {
	item := patternDrawItem(t)
	viewer := &identitykit.Profile{ID: "learner-1"}
	handler := withOpenCatalogEngine(NewHandler(&stubStore{item: copyOfItem(item)}, stubAuth{profile: viewer}))
	mux := http.NewServeMux()
	handler.Register(mux)
	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/content/checkpoints/stacks-queues-pattern-quest", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("checkpoint read: %d %s", recorder.Code, recorder.Body.String())
	}
	var served ContentCheckpoint
	if err := json.Unmarshal(recorder.Body.Bytes(), &served); err != nil {
		t.Fatal(err)
	}
	key, ok := gradeKeyFromItemForViewer(item, viewer.ID)
	if !ok {
		t.Fatal("grade key failed to load")
	}
	for index, id := range key.DrawQuestionIDs {
		if served.Questions[index].ID != id {
			t.Fatalf("question %d: served %q, graded %q", index, served.Questions[index].ID, id)
		}
	}
	itemRecorder := httptest.NewRecorder()
	mux.ServeHTTP(itemRecorder, httptest.NewRequest(http.MethodGet, "/api/content/items/stacks-queues-pattern-quest", nil))
	if itemRecorder.Code != http.StatusOK {
		t.Fatalf("item read: %d %s", itemRecorder.Code, itemRecorder.Body.String())
	}
	var publicItem ContentItem
	if err := json.Unmarshal(itemRecorder.Body.Bytes(), &publicItem); err != nil {
		t.Fatal(err)
	}
	var body struct {
		Questions []struct {
			ID string `json:"id"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(publicItem.LessonBody, &body); err != nil {
		t.Fatal(err)
	}
	for index, id := range key.DrawQuestionIDs {
		if body.Questions[index].ID != id {
			t.Fatalf("question %d: item body %q, graded %q", index, body.Questions[index].ID, id)
		}
	}
}
