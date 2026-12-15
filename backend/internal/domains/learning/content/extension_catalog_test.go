package content

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestExtensionLessonBody(t *testing.T) {
	minutes := func(n int) *int { return &n }
	lesson := func(blocks string, mutate func(*extensionLesson)) extensionLesson {
		t.Helper()
		out := extensionLesson{ID: "ext-math-limits", Title: "Limits", ContentVersion: "1.0.0"}
		if err := json.Unmarshal([]byte(blocks), &out.Blocks); err != nil {
			t.Fatal(err)
		}
		if mutate != nil {
			mutate(&out)
		}
		return out
	}

	body, err := extensionLessonBody(lesson(`[{"kind":"heading","level":2,"text":"Limits"},{"kind":"prose","text":"Approach."}]`, nil))
	if err != nil {
		t.Fatal(err)
	}
	var decoded struct {
		Blocks []map[string]any `json:"blocks"`
	}
	if err := json.Unmarshal(body, &decoded); err != nil || len(decoded.Blocks) != 2 || decoded.Blocks[1]["text"] != "Approach." {
		t.Fatalf("lesson body = %s, %v", body, err)
	}

	for name, tc := range map[string]struct {
		lesson extensionLesson
		want   string
	}{
		"no blocks":       {lesson(`[]`, nil), "at least one block"},
		"core-only block": {lesson(`[{"kind":"html","html":"<b>x</b>"}]`, nil), `unsupported kind "html"`},
		"missing kind":    {lesson(`[{"text":"x"}]`, nil), "unsupported kind"},
		"not an object":   {lesson(`["prose"]`, nil), "unsupported kind"},
		"no version": {lesson(`[{"kind":"divider"}]`, func(l *extensionLesson) {
			l.ContentVersion = " "
		}), "content version"},
		"minutes out of range": {lesson(`[{"kind":"divider"}]`, func(l *extensionLesson) {
			l.EstimatedMinutes = minutes(0)
		}), "estimated minutes"},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := extensionLessonBody(tc.lesson); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestExtensionLessonBook(t *testing.T) {
	base := func(book string) extensionLesson {
		t.Helper()
		out := extensionLesson{ID: "ext-math-limits", Title: "Limits", ContentVersion: "1.1.0", Book: json.RawMessage(book)}
		if err := json.Unmarshal([]byte(`[{"kind":"prose","text":"Approach."},{"kind":"code","lang":"python","code":"print(2)"}]`), &out.Blocks); err != nil {
			t.Fatal(err)
		}
		return out
	}
	quiz := `[{"prompt":"a?","choices":["1","2"],"answerIndex":1,"explanation":"x"},{"prompt":"b?","choices":["1","2"],"answerIndex":0,"explanation":"x"},{"prompt":"c?","choices":["1","2","3"],"answerIndex":2,"explanation":"x"}]`
	body, err := extensionLessonBody(base(`{"definition":{"keyword":"Limit","examples":["x -> 1"]},"anatomy":{"title":"Shape","lines":[{"code":"x := 1"}],"caption":"One"},"nestedCircles":{"title":"Chain","outer":"f","chain":["g"],"aside":"note","caption":"Two"},"verbFlow":{"title":"Verbs","format":"%d","verbs":[{"verb":"%d","value":"1","render":"1","tone":"blue"}],"output":"1","caption":"Three"},"quiz":` + quiz +
		`,"comic":{"title":"t","panels":[]},"animation":{"id":"a"},"doodles":{"title":"d"},"game":"binary-search","similar":["ext-math-other"]}`))
	if err != nil {
		t.Fatal(err)
	}
	var decoded struct {
		NotebookContent struct {
			Definition    map[string]any `json:"definition"`
			Anatomy       map[string]any `json:"anatomy"`
			NestedCircles map[string]any `json:"nestedCircles"`
			VerbFlow      map[string]any `json:"verbFlow"`
			Quiz          struct {
				Questions []map[string]any `json:"questions"`
			} `json:"quiz"`
		} `json:"notebookContent"`
		NotebookComic map[string]any `json:"notebookComic"`
		LessonBook    struct {
			Animation map[string]any `json:"animation"`
			Doodles   map[string]any `json:"doodles"`
			Game      string         `json:"game"`
			Similar   []string       `json:"similar"`
		} `json:"lessonBook"`
	}
	if err := json.Unmarshal(body, &decoded); err != nil {
		t.Fatal(err)
	}
	if decoded.NotebookContent.Definition["keyword"] != "Limit" ||
		decoded.NotebookContent.Anatomy["title"] != "Shape" ||
		decoded.NotebookContent.NestedCircles["title"] != "Chain" ||
		decoded.NotebookContent.VerbFlow["title"] != "Verbs" ||
		len(decoded.NotebookContent.Quiz.Questions) != 3 ||
		decoded.NotebookComic["title"] != "t" || decoded.LessonBook.Animation["id"] != "a" ||
		decoded.LessonBook.Doodles["title"] != "d" || decoded.LessonBook.Game != "binary-search" ||
		len(decoded.LessonBook.Similar) != 1 {
		t.Fatalf("lesson body = %s", body)
	}

	plain, err := extensionLessonBody(base(``))
	if err != nil || strings.Contains(string(plain), "lessonBook") || strings.Contains(string(plain), "notebookContent") {
		t.Fatalf("book-less body = %s, %v", plain, err)
	}

	for name, tc := range map[string]struct{ book, want string }{
		"unknown field":   {`{"music":"x"}`, "unknown field"},
		"short quiz":      {`{"quiz":[]}`, "0 questions"},
		"bad answer":      {`{"quiz":[{"prompt":"a","choices":["1","2"],"answerIndex":2,"explanation":""},{"prompt":"a","choices":["1","2"],"answerIndex":0,"explanation":""},{"prompt":"a","choices":["1","2"],"answerIndex":0,"explanation":""}]}`, "valid answerIndex"},
		"array animation": {`{"animation":[]}`, "animation must be an object"},
		"bad game":        {`{"game":"Binary Search"}`, "not a Dojo game id"},
		"self similar":    {`{"similar":["ext-math-limits"]}`, "not another item id"},
		"empty similar":   {`{"similar":[]}`, "0 ids"},
		"twice similar":   {`{"similar":["ext-math-a","ext-math-a"]}`, "twice"},
		"not an object":   {`[1]`, "book"},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := extensionLessonBody(base(tc.book)); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want %q", err, tc.want)
			}
		})
	}
}

// The API applies backend/packs/catalog.json at startup and refuses to
// start on an error, so the committed catalog must pass the same validation.
func TestCommittedCoursePackCatalogIsValid(t *testing.T) {
	catalog, digest, err := readExtensionCatalog(filepath.Join("..", "..", "..", "..", "packs", "catalog.json"))
	if err != nil {
		t.Fatal(err)
	}
	if err := validateExtensionCatalog(catalog); err != nil {
		t.Fatal(err)
	}
	if digest == "" || len(catalog.Packs) == 0 {
		t.Fatalf("committed catalog is empty: %d packs", len(catalog.Packs))
	}
}

func TestValidateExtensionCatalogRejects(t *testing.T) {
	lesson := func(id string, prereqs ...string) extensionLesson {
		return extensionLesson{
			ID: id, Title: id, ContentVersion: "1", Prereqs: prereqs,
			Blocks: []json.RawMessage{json.RawMessage(`{"kind":"prose","text":"x"}`)},
		}
	}
	pack := func(id string, lessons ...extensionLesson) extensionPack {
		return extensionPack{ID: id, Version: "1.0.0", Title: id, Courses: []extensionCourse{{
			ID: "ext-" + id + "-course", Title: "Course",
			Topics: []extensionTopic{{ID: "ext-" + id + "-topic", Title: "Topic", Lessons: lessons}},
		}}}
	}
	withProblem := func(p extensionPack, problem extensionProblem) extensionPack {
		p.Courses[0].Topics[0].Problems = []extensionProblem{problem}
		return p
	}
	problem := extensionProblem{ID: "ext-a-p", Title: "P", Difficulty: "Easy"}
	problem.Animations = append(problem.Animations, struct {
		ID      string `json:"id"`
		Label   string `json:"label"`
		Default bool   `json:"default"`
	}{ID: "ext-a-p", Label: "P", Default: true})

	if err := validateExtensionCatalog(extensionCatalog{Schema: 1, Packs: []extensionPack{
		pack("a", lesson("ext-a-one"), lesson("ext-a-two", "ext-a-one")), withProblem(pack("b"), extensionProblem{}),
	}}); err == nil || !strings.Contains(err.Error(), "pack b") {
		t.Fatalf("expected an invalid problem in pack b, got %v", err)
	}
	for name, tc := range map[string]struct {
		packs []extensionPack
		want  string
	}{
		"overlapping pack IDs": {[]extensionPack{pack("foo-bar"), pack("foo")}, "overlap"},
		"prerequisite in another pack": {
			[]extensionPack{pack("bar", lesson("ext-bar-one")), pack("foo", lesson("ext-foo-one", "ext-bar-one"))},
			"not another item in this pack",
		},
		"prerequisite cycle": {
			[]extensionPack{pack("a", lesson("ext-a-one", "ext-a-two"), lesson("ext-a-two", "ext-a-one"))},
			"prerequisite cycle",
		},
		"self prerequisite": {[]extensionPack{pack("a", lesson("ext-a-one", "ext-a-one"))}, "not another item"},
		"bad difficulty": {
			[]extensionPack{withProblem(pack("a"), func() extensionProblem { p := problem; p.Difficulty = ""; return p }())},
			"difficulty",
		},
		"ID outside the pack": {[]extensionPack{pack("a", lesson("ext-b-one"))}, `expected prefix "ext-a-"`},
		"doubled hyphen ID":   {[]extensionPack{pack("a", lesson("ext-a--one"))}, "invalid items ID"},
	} {
		t.Run(name, func(t *testing.T) {
			err := validateExtensionCatalog(extensionCatalog{Schema: 1, Packs: tc.packs})
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestReadExtensionCatalogRejectsNUL(t *testing.T) {
	raw := `{"schema":1,"packs":[{"id":"a","version":"1","title":"A\u0000","courses":[]}]}`
	path := filepath.Join(t.TempDir(), "catalog.json")
	wrapped := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256([]byte(raw)), raw)
	if err := os.WriteFile(path, []byte(wrapped), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, _, err := readExtensionCatalog(path); err == nil || !strings.Contains(err.Error(), "NUL") {
		t.Fatalf("expected a NUL error, got %v", err)
	}
}

func TestExtensionCourseFamily(t *testing.T) {
	cases := []struct {
		pack extensionPack
		want string
	}{
		{extensionPack{ID: "math"}, "Mathematics"},
		{extensionPack{ID: "linear-algebra", TrackSection: "Mathematics"}, "Mathematics"},
		{extensionPack{ID: "go"}, "Go"},
		{extensionPack{ID: "java"}, "Java"},
		{extensionPack{ID: "python"}, "Python"},
		{extensionPack{ID: "rust", TrackSection: "Programming Languages"}, "Other"},
		{extensionPack{ID: "systems", TrackSection: "Design"}, "Design"},
	}
	for _, tc := range cases {
		if got := extensionCourseFamily(tc.pack); got != tc.want {
			t.Fatalf("extensionCourseFamily(%+v) = %q, want %q", tc.pack, got, tc.want)
		}
	}
}

func TestExtensionItemHealthDefaults(t *testing.T) {
	skills := extensionItemSkills(nil, "ext-math-limits", "ext-math-calculus", []string{"calculus", "limits", "ext-math-limits"})
	wantSkills := "ext-math-limits,ext-math-calculus,calculus,limits"
	if got := strings.Join(skills, ","); got != wantSkills {
		t.Fatalf("extensionItemSkills = %q, want %q", got, wantSkills)
	}
	explicit := extensionItemSkills([]string{"custom-skill"}, "ext-math-limits", "ext-math-calculus", []string{"ignored"})
	if strings.Join(explicit, ",") != "custom-skill" {
		t.Fatalf("explicit skills overwritten: %v", explicit)
	}
	objectives := extensionItemObjectives(nil, "Pass Limits Quiz at 100%.")
	if len(objectives) != 1 || objectives[0] != "Pass Limits Quiz at 100%." {
		t.Fatalf("extensionItemObjectives = %v", objectives)
	}
}
