package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

// seededQuizRow matches one quiz row of the items insert in backend/db/seeds/content_seed.sql:
// id, course, ..., content_version, pass_pct (always 100), then the lesson_body
// jsonb literal that runs to the end of the line.
var seededQuizRow = regexp.MustCompile(`^  \('([^']+)', '([^']+)', .*, 'quiz', .*'([^']*)', 100, '(\{"kind".*)'::jsonb, `)

// seededQuizItems returns every quiz row of the embedded content seed as the
// published content item the API would load for it.
func seededQuizItems(t *testing.T) []*ContentItem {
	t.Helper()
	var items []*ContentItem
	for _, line := range strings.Split(string(embeddeddb.ContentSeedSQL), "\n") {
		if !strings.HasPrefix(line, "  ('") || !strings.Contains(line, ", 'quiz', ") {
			continue
		}
		m := seededQuizRow.FindStringSubmatch(line)
		if m == nil {
			t.Fatalf("unrecognised quiz row in the content seed: %.120s", line)
		}
		items = append(items, publishedContentItemForTest(&ContentItem{
			ID: m[1], CourseID: m[2], Kind: "quiz", Title: m[1], ContentVersion: m[3],
			LessonBody: json.RawMessage(strings.ReplaceAll(m[4], "''", "'")),
		}))
	}
	if len(items) < 40 {
		t.Fatalf("content seed has %d quiz rows; expected the full checkpoint set", len(items))
	}
	return items
}

// authoredCorrectLabels reads the answer straight from the authored seed JSON,
// independent of everything checkpointFromItem derives.
func authoredCorrectLabels(t *testing.T, item *ContentItem) map[string]string {
	t.Helper()
	var body struct {
		Questions []struct {
			ID      string `json:"id"`
			Choices []struct {
				Label     string `json:"label"`
				IsCorrect bool   `json:"isCorrect"`
			} `json:"choices"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(item.LessonBody, &body); err != nil {
		t.Fatalf("%s: %v", item.ID, err)
	}
	out := make(map[string]string, len(body.Questions))
	for _, q := range body.Questions {
		for _, c := range q.Choices {
			if c.IsCorrect {
				out[q.ID] = c.Label
			}
		}
	}
	return out
}

func copyOfItem(item *ContentItem) *ContentItem {
	cp := *item
	cp.LessonBody = append(json.RawMessage(nil), item.LessonBody...)
	return &cp
}

func getPublic(t *testing.T, item *ContentItem, path string) []byte {
	t.Helper()
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: item}, stubAuth{}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET %s: %d %s", path, rec.Code, rec.Body.String())
	}
	return rec.Body.Bytes()
}

var positionalChoiceID = regexp.MustCompile(`#[0-9]+$`)

// TestSeededCheckpointAnswersAreNotRecoverableFromThePublicPayload runs the
// attacker's view over the real seeded quizzes: a signed-in learner who reads
// only the public checkpoint payload (or the item endpoint's quiz body) must
// not find the answer in the position of a choice or in the shape of its id.
// The authoring convention puts the correct choice first for 1103 of 1103
// seeded questions and ids used to be `<questionId>#<index>`, so "pick the
// first listed choice" or "forge <qid>#0" passed every checkpoint first try.
func TestSeededCheckpointAnswersAreNotRecoverableFromThePublicPayload(t *testing.T) {
	const (
		maxFirstListedShare = 0.40 // chance is ~0.26 on the seeded 3- and 4-choice mix
		maxPositionShare    = 0.40 // for the four-choice questions
	)
	var (
		questions, firstOnCheckpoint, firstOnItem, forged, positional int
		fourChoice                                                    int
		correctAtPosition                                             [4]int
	)
	for _, item := range seededQuizItems(t) {
		key, ok := GradeKeyFromItem(copyOfItem(item))
		if !ok {
			t.Fatalf("%s: no grade key", item.ID)
		}
		authored := authoredCorrectLabels(t, item)

		var checkpoint ContentCheckpoint
		if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/checkpoints/"+item.ID), &checkpoint); err != nil {
			t.Fatal(err)
		}
		if len(checkpoint.Questions) != len(key.QuestionIDs) {
			t.Fatalf("%s: payload has %d questions, key has %d", item.ID, len(checkpoint.Questions), len(key.QuestionIDs))
		}

		var served ContentItem
		if err := json.Unmarshal(getPublic(t, copyOfItem(item), "/api/content/items/"+item.ID), &served); err != nil {
			t.Fatal(err)
		}
		var servedBody struct {
			Questions []struct {
				ID      string `json:"id"`
				Choices []struct {
					Label string `json:"label"`
				} `json:"choices"`
			} `json:"questions"`
		}
		if err := json.Unmarshal(served.LessonBody, &servedBody); err != nil {
			t.Fatalf("%s: item lessonBody: %v", item.ID, err)
		}
		if len(servedBody.Questions) != len(checkpoint.Questions) {
			t.Fatalf("%s: item body has %d questions, checkpoint %d", item.ID, len(servedBody.Questions), len(checkpoint.Questions))
		}

		itemFirst := 0
		for qi, q := range checkpoint.Questions {
			questions++
			correctID := key.CorrectChoiceByQuestion[q.ID]

			// Attack 1: take the first choice the checkpoint endpoint lists.
			if q.Choices[0].ID == correctID {
				firstOnCheckpoint++
				itemFirst++
			}
			// Attack 2: forge the positional id without reading the choices.
			if correctID == q.ID+"#0" {
				forged++
			}
			for _, c := range q.Choices {
				if positionalChoiceID.MatchString(c.ID) {
					positional++
				}
			}
			// Attack 3: take the first choice the item endpoint's quiz body lists
			// (it carries labels, so compare by the authored correct label).
			if got := servedBody.Questions[qi]; got.ID != q.ID {
				t.Fatalf("%s: item body question %d is %q, checkpoint has %q", item.ID, qi, got.ID, q.ID)
			} else if got.Choices[0].Label == authored[q.ID] {
				firstOnItem++
			}

			// The grader must still accept the right answer: the key's id is one of
			// the listed ids, exactly once, and it names the authored correct text.
			matches := 0
			for pos, c := range q.Choices {
				if c.ID != correctID {
					continue
				}
				matches++
				if c.Label != authored[q.ID] {
					t.Fatalf("%s/%s: key id names %q, authored answer is %q", item.ID, q.ID, c.Label, authored[q.ID])
				}
				if len(q.Choices) == 4 {
					correctAtPosition[pos]++
				}
			}
			if matches != 1 {
				t.Fatalf("%s/%s: key id %q matches %d listed choices", item.ID, q.ID, correctID, matches)
			}
			if len(q.Choices) == 4 {
				fourChoice++
			}
		}
		if len(checkpoint.Questions) >= 8 && itemFirst == len(checkpoint.Questions) {
			t.Errorf("%s: the first listed choice is correct for all %d questions", item.ID, itemFirst)
		}
	}

	t.Logf("%d questions: first-listed correct on checkpoint=%d item=%d, qid#0 correct=%d, positional ids=%d, four-choice position histogram=%v",
		questions, firstOnCheckpoint, firstOnItem, forged, positional, correctAtPosition)
	if share := float64(firstOnCheckpoint) / float64(questions); share > maxFirstListedShare {
		t.Errorf("first listed checkpoint choice is correct for %.0f%% of questions (max %.0f%%)", share*100, maxFirstListedShare*100)
	}
	if share := float64(firstOnItem) / float64(questions); share > maxFirstListedShare {
		t.Errorf("first listed item-body choice is correct for %.0f%% of questions (max %.0f%%)", share*100, maxFirstListedShare*100)
	}
	if forged != 0 || positional != 0 {
		t.Errorf("choice ids still encode the authored position: qid#0 correct for %d questions, %d positional ids", forged, positional)
	}
	for pos, n := range correctAtPosition {
		if share := float64(n) / float64(fourChoice); share > maxPositionShare {
			t.Errorf("the correct choice sits at position %d for %.0f%% of four-choice questions (max %.0f%%)", pos, share*100, maxPositionShare*100)
		}
	}
}
