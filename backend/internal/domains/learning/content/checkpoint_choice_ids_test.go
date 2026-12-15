package content

import (
	"encoding/json"
	"reflect"
	"strconv"
	"strings"
	"testing"
)

const choiceIDsQuizBody = `{
	"kind": "checkpoint",
	"contentVersion": "body-v1",
	"questions": [
		{
			"id": "q1",
			"prompt": "Which invariant keeps the window valid?",
			"explain": "Shrink from the left while the window is invalid.",
			"choices": [
				{"label": "Window validity", "isCorrect": true, "icon": "sliding-window"},
				{"label": "Random order", "isCorrect": false},
				{"label": "Sorted input", "isCorrect": false},
				{"label": "None of these", "isCorrect": false}
			]
		},
		{
			"id": "q2",
			"prompt": "What does one pass cost?",
			"explain": "Each element enters and leaves the window once.",
			"choices": [
				{"label": "O(n)", "isCorrect": true},
				{"label": "O(n^2)", "isCorrect": false},
				{"label": "O(1)", "isCorrect": false},
				{"label": "None of these", "isCorrect": false}
			]
		}
	]
}`

func choiceIDsItem(id, version, body string) *ContentItem {
	return publishedContentItemForTest(&ContentItem{
		ID: id, CourseID: "arrays", Kind: "quiz", Title: id, ContentVersion: version,
		LessonBody: json.RawMessage(body),
	})
}

func mustCheckpoint(t *testing.T, item *ContentItem) *ContentCheckpoint {
	t.Helper()
	cp, ok := checkpointFromItem(item)
	if !ok {
		t.Fatalf("%s is not a valid checkpoint", item.ID)
	}
	return cp
}

// reverseAuthoredChoices returns body with every question's choices written in
// the opposite order, i.e. the same quiz authored differently.
func reverseAuthoredChoices(t *testing.T, body string) string {
	t.Helper()
	var doc map[string]any
	if err := json.Unmarshal([]byte(body), &doc); err != nil {
		t.Fatal(err)
	}
	for _, q := range doc["questions"].([]any) {
		choices := q.(map[string]any)["choices"].([]any)
		for i, j := 0, len(choices)-1; i < j; i, j = i+1, j-1 {
			choices[i], choices[j] = choices[j], choices[i]
		}
	}
	out, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func idsByLabel(q ContentQuestion) map[string]string {
	out := make(map[string]string, len(q.Choices))
	for _, c := range q.Choices {
		out[c.Label] = c.ID
	}
	return out
}

func TestCheckpointChoiceIDsAreOpaqueStableAndIndependentOfAuthoredOrder(t *testing.T) {
	item := choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody)
	first := mustCheckpoint(t, item)
	if again := mustCheckpoint(t, item); !reflect.DeepEqual(first, again) {
		t.Fatalf("the same item produced two different checkpoints:\n%+v\n%+v", first, again)
	}

	// The same quiz authored in the opposite order must read identically: ids,
	// served order and the correct flag all follow the choice text, not its slot.
	reversed := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "1.0.0", reverseAuthoredChoices(t, choiceIDsQuizBody)))
	if !reflect.DeepEqual(first, reversed) {
		t.Fatalf("authored order leaked into the checkpoint:\n%+v\n%+v", first, reversed)
	}

	for _, q := range first.Questions {
		seen := map[string]bool{}
		correct := 0
		for pos, c := range q.Choices {
			if c.ID == "" || positionalChoiceID.MatchString(c.ID) || strings.Contains(c.ID, q.ID) {
				t.Errorf("%s: choice id %q is empty, positional or built from the question id", q.ID, c.ID)
			}
			if seen[c.ID] {
				t.Errorf("%s: choice id %q is listed twice", q.ID, c.ID)
			}
			seen[c.ID] = true
			if c.SortOrder != pos {
				t.Errorf("%s: choice %q sortOrder=%d but is listed at position %d; the authored slot must not survive", q.ID, c.Label, c.SortOrder, pos)
			}
			if c.IsCorrect {
				correct++
			}
		}
		if correct != 1 {
			t.Errorf("%s: %d correct choices", q.ID, correct)
		}
	}

	// The icon belongs to its own choice, wherever that choice is listed.
	for _, c := range first.Questions[0].Choices {
		if (c.Label == "Window validity") != (c.Icon == "sliding-window") {
			t.Errorf("icon %q followed the wrong choice %q", c.Icon, c.Label)
		}
	}

	// A label reused by another question is a different choice with a different id.
	if idsByLabel(first.Questions[0])["None of these"] == idsByLabel(first.Questions[1])["None of these"] {
		t.Fatal("two questions share the id of an identically worded choice")
	}
}

func TestCheckpointChoiceIDsDependOnItemVersionQuestionAndLabel(t *testing.T) {
	base := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody))
	q1 := idsByLabel(base.Questions[0])

	other := mustCheckpoint(t, choiceIDsItem("strings-checkpoint", "1.0.0", choiceIDsQuizBody))
	bumped := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "1.0.1", choiceIDsQuizBody))
	for name, cp := range map[string]*ContentCheckpoint{"item id": other, "content version": bumped} {
		for label, id := range idsByLabel(cp.Questions[0]) {
			if id == q1[label] {
				t.Errorf("changing the %s kept the id of %q", name, label)
			}
		}
	}

	// Rewording one choice re-keys only that choice.
	edited := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "1.0.0",
		strings.Replace(choiceIDsQuizBody, `"Random order"`, `"Arbitrary order"`, 1)))
	got := idsByLabel(edited.Questions[0])
	if _, still := got["Random order"]; still {
		t.Fatal("edited label is still offered")
	}
	if got["Arbitrary order"] == q1["Random order"] {
		t.Error("a reworded choice kept its old id, so a stale answer would map onto new text")
	}
	for _, label := range []string{"Window validity", "Sorted input", "None of these"} {
		if got[label] != q1[label] {
			t.Errorf("rewording a sibling changed the id of %q", label)
		}
	}
}

func TestCheckpointKeepsExplicitAuthoredChoiceIDsVerbatim(t *testing.T) {
	body := `{"questions":[{"id":"q1","prompt":"Pick one","choices":[
		{"id":"alpha","label":"First","isCorrect":true},
		{"id":" beta ","label":"Second","isCorrect":false},
		{"label":"Third","isCorrect":false}
	]}]}`
	cp := mustCheckpoint(t, choiceIDsItem("explicit", "1", body))
	got := idsByLabel(cp.Questions[0])
	if got["First"] != "alpha" || got["Second"] != "beta" {
		t.Fatalf("authored ids were rewritten: %v", got)
	}
	if got["Third"] == "" || got["Third"] == "q1#2" {
		t.Fatalf("the choice without an authored id got %q", got["Third"])
	}
	reversed := mustCheckpoint(t, choiceIDsItem("explicit", "1", reverseAuthoredChoices(t, body)))
	if !reflect.DeepEqual(cp, reversed) {
		t.Fatalf("explicit ids made the served order depend on authoring:\n%+v\n%+v", cp, reversed)
	}
	key, ok := GradeKeyFromItem(choiceIDsItem("explicit", "1", body))
	if !ok || key.CorrectChoiceByQuestion["q1"] != "alpha" {
		t.Fatalf("grade key = %+v, %v", key, ok)
	}
}

func TestCheckpointGivesIdenticallyWordedChoicesDistinctIDs(t *testing.T) {
	body := `{"questions":[{"id":"q1","prompt":"Pick one","choices":[
		{"label":"Same","isCorrect":true},
		{"label":"Same","isCorrect":false},
		{"label":"Other","isCorrect":false}
	]}]}`
	cp := mustCheckpoint(t, choiceIDsItem("dupes", "1", body))
	seen := map[string]bool{}
	for _, c := range cp.Questions[0].Choices {
		if seen[c.ID] {
			t.Fatalf("two choices share id %q: %+v", c.ID, cp.Questions[0].Choices)
		}
		seen[c.ID] = true
	}
}

func TestCheckpointGradeKeyUsesTheServedIDsAndVersion(t *testing.T) {
	item := choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody)
	cp := mustCheckpoint(t, item)
	key, ok := GradeKeyFromItem(item)
	if !ok {
		t.Fatal("no grade key")
	}
	if key.ContentVersion != cp.ContentVersion {
		t.Fatalf("key version %q != served version %q", key.ContentVersion, cp.ContentVersion)
	}
	for _, q := range cp.Questions {
		served := make([]string, 0, len(q.Choices))
		correct := ""
		for _, c := range q.Choices {
			served = append(served, c.ID)
			if c.IsCorrect {
				correct = c.ID
			}
		}
		if key.CorrectChoiceByQuestion[q.ID] != correct {
			t.Errorf("%s: key says %q, served correct choice is %q", q.ID, key.CorrectChoiceByQuestion[q.ID], correct)
		}
		if !reflect.DeepEqual(key.ChoiceIDsByQuestion[q.ID], served) {
			t.Errorf("%s: key lists choices %v, payload serves %v", q.ID, key.ChoiceIDsByQuestion[q.ID], served)
		}
	}
}

// A payload cached under the old positional scheme carries the bare item
// version; the version served now names the id scheme, so the grader's existing
// "this checkpoint changed" check refuses the stale payload instead of grading
// its ids as wrong answers.
func TestCheckpointContentVersionNamesTheChoiceIDScheme(t *testing.T) {
	cp := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody))
	if cp.ContentVersion == "1.0.0" || !strings.HasPrefix(cp.ContentVersion, "1.0.0+") {
		t.Fatalf("served version %q does not extend the item version with an id-scheme marker", cp.ContentVersion)
	}
	fromBody := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "", choiceIDsQuizBody))
	if !strings.HasPrefix(fromBody.ContentVersion, "body-v1+") {
		t.Fatalf("version falling back to the body's = %q", fromBody.ContentVersion)
	}
	bare := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "", `{"questions":[{"id":"q1","prompt":"p","choices":[{"label":"a","isCorrect":true},{"label":"b"}]}]}`))
	if !strings.HasPrefix(bare.ContentVersion, "1+") {
		t.Fatalf("default version = %q", bare.ContentVersion)
	}
}

// Clients that list Pattern Quests and then open one must see one version for
// it, so the list carries the same id-scheme marker as the checkpoint itself.
func TestPatternQuestListServesTheCheckpointContentVersion(t *testing.T) {
	t.Cleanup(invalidateCatalogCache)
	invalidateCatalogCache()
	item := choiceIDsItem("graphs-pattern-quest", "2.0.0", choiceIDsQuizBody)
	var listed []ContentPatternQuest
	if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/pattern-quests"), &listed); err != nil {
		t.Fatal(err)
	}
	var served ContentCheckpoint
	if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/checkpoints/graphs-pattern-quest"), &served); err != nil {
		t.Fatal(err)
	}
	if len(listed) != 1 || listed[0].ContentVersion != served.ContentVersion {
		t.Fatalf("list says %+v, checkpoint says %q", listed, served.ContentVersion)
	}
}

// The item endpoint ships the whole quiz body, so it must list choices the way
// the checkpoint endpoint does or it is the one-fetch-away copy of the answer
// order the checkpoint endpoint no longer gives out.
func TestPublicItemQuizBodyListsChoicesLikeTheCheckpoint(t *testing.T) {
	item := choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody)
	cp := mustCheckpoint(t, copyOfItem(item))

	var served ContentItem
	if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/items/arrays-checkpoint"), &served); err != nil {
		t.Fatal(err)
	}
	var body struct {
		Questions []struct {
			ID      string `json:"id"`
			Explain string `json:"explain"`
			Choices []struct {
				ID        string `json:"id"`
				Label     string `json:"label"`
				IsCorrect *bool  `json:"isCorrect"`
				Correct   *bool  `json:"correct"`
				Icon      string `json:"icon"`
			} `json:"choices"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(served.LessonBody, &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Questions) != len(cp.Questions) {
		t.Fatalf("questions = %d, want %d", len(body.Questions), len(cp.Questions))
	}
	for qi, want := range cp.Questions {
		got := body.Questions[qi]
		if got.ID != want.ID || len(got.Choices) != len(want.Choices) {
			t.Fatalf("question %d = %+v", qi, got)
		}
		for ci, c := range want.Choices {
			g := got.Choices[ci]
			if g.ID != c.ID || g.Label != c.Label || g.Icon != c.Icon {
				t.Errorf("%s choice %d: item body has %+v, checkpoint has %+v", want.ID, ci, g, c)
			}
			if g.IsCorrect != nil || g.Correct != nil {
				t.Errorf("%s choice %d leaked its answer flag", want.ID, ci)
			}
		}
	}
}

func TestPublicItemQuizBodyHidesAuthoredSlotsWrittenAsSortOrder(t *testing.T) {
	body := `{"questions":[{"id":"q1","prompt":"p","choices":[
		{"label":"right","isCorrect":true,"sortOrder":0},
		{"label":"wrong","isCorrect":false,"sortOrder":1},
		{"label":"worse","isCorrect":false,"sortOrder":2}
	]}]}`
	var served ContentItem
	if err := json.Unmarshal(getPublic(t, choiceIDsItem("sorted", "1", body), "/api/content/items/sorted"), &served); err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Questions []struct {
			Choices []struct {
				Label     string `json:"label"`
				SortOrder int    `json:"sortOrder"`
			} `json:"choices"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(served.LessonBody, &doc); err != nil {
		t.Fatal(err)
	}
	for pos, c := range doc.Questions[0].Choices {
		if c.SortOrder != pos {
			t.Errorf("%q is listed at %d but claims sortOrder %d, which names its authored slot", c.Label, pos, c.SortOrder)
		}
	}
}

// Malformed quiz bodies are never graded, but the item endpoint still serves
// them to a learner who is entitled to the item, so they get no authored order
// either.
func TestPublicItemQuizBodyShufflesEvenWhenTheCheckpointIsNotGradable(t *testing.T) {
	// No correct choice at all: not a valid checkpoint, still a quiz body.
	var questions []string
	for i := 0; i < 40; i++ {
		questions = append(questions, `{"id":"q`+strconv.Itoa(i)+`","prompt":"p","choices":[{"label":"first"},{"label":"second"},{"label":"third"},{"label":"fourth"}]}`)
	}
	body := `{"questions":[` + strings.Join(questions, ",") + `]}`
	item := choiceIDsItem("draft-quiz", "1", body)
	if _, ok := checkpointFromItem(copyOfItem(item)); ok {
		t.Fatal("fixture unexpectedly valid")
	}
	var served ContentItem
	if err := json.Unmarshal(getPublic(t, item, "/api/content/items/draft-quiz"), &served); err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Questions []struct {
			Choices []struct {
				Label string `json:"label"`
			} `json:"choices"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(served.LessonBody, &doc); err != nil {
		t.Fatal(err)
	}
	authoredFirst := 0
	for _, q := range doc.Questions {
		if q.Choices[0].Label == "first" {
			authoredFirst++
		}
	}
	if authoredFirst == len(doc.Questions) {
		t.Fatal("an unvalidated quiz body is still served in authored order")
	}
}

func TestGradeKeyNamesTheDrawTheWebSurfaceDeals(t *testing.T) {
	withDraw := func(draw string) *ContentItem {
		body := strings.Replace(choiceIDsQuizBody, `"questions": [`, draw+`"questions": [`, 1)
		return choiceIDsItem("arrays-checkpoint", "1.0.0", body)
	}
	key, ok := GradeKeyFromItem(withDraw(`"drawCount": 1,`))
	if !ok || len(key.QuestionIDs) < 2 {
		t.Fatalf("key = %+v ok=%v", key, ok)
	}
	if len(key.DrawQuestionIDs) != 1 || key.DrawQuestionIDs[0] != key.QuestionIDs[0] {
		t.Fatalf("draw = %v, want the first served question %q", key.DrawQuestionIDs, key.QuestionIDs[0])
	}
	// No draw, or a draw that is the whole bank, leaves nothing to narrow.
	for label, item := range map[string]*ContentItem{
		"no drawCount": choiceIDsItem("arrays-checkpoint", "1.0.0", choiceIDsQuizBody),
		"whole bank":   withDraw(`"drawCount": ` + strconv.Itoa(len(key.QuestionIDs)) + `,`),
	} {
		k, ok := GradeKeyFromItem(item)
		if !ok || len(k.DrawQuestionIDs) != 0 {
			t.Errorf("%s: draw = %v", label, k.DrawQuestionIDs)
		}
	}
}

func TestCheckpointRefusesRepeatedQuestionOrChoiceIDs(t *testing.T) {
	for name, body := range map[string]string{
		"repeated question id": `{"questions": [
			{"id": "q1", "prompt": "First?", "choices": [
				{"label": "Yes", "isCorrect": true}, {"label": "No", "isCorrect": false}]},
			{"id": "q1", "prompt": "Second?", "choices": [
				{"label": "Up", "isCorrect": true}, {"label": "Down", "isCorrect": false}]}
		]}`,
		"repeated choice id": `{"questions": [
			{"id": "q1", "prompt": "Which?", "choices": [
				{"id": "a", "label": "Right", "isCorrect": true},
				{"id": "a", "label": "Wrong", "isCorrect": false}]}
		]}`,
	} {
		t.Run(name, func(t *testing.T) {
			item := choiceIDsItem("dup-quiz", "v1", body)
			item.CurriculumRole = "assessment"
			item.SkillIDs = []string{"sliding-window"}
			item.LearningObjectives = []string{"Pick the invariant"}
			if _, ok := checkpointFromItem(item); ok {
				t.Fatal("a checkpoint that cannot be graded by id must not be served or published")
			}
			if err := validateItemPublishContract(item); err == nil {
				t.Fatal("publish must refuse a checkpoint with repeated ids")
			}
		})
	}
}
