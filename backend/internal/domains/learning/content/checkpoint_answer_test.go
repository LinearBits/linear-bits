package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const answerQuestID = "graphs-pattern-quest"

func answerQuestItem() *ContentItem {
	return choiceIDsItem(answerQuestID, "2.0.0", choiceIDsQuizBody)
}

func postCheckpointAnswer(t *testing.T, h *Handler, id, body string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/content/checkpoints/"+id+"/answer", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(rec, req)
	return rec
}

func answerBody(t *testing.T, questionID, choiceID string, version *string) string {
	t.Helper()
	raw, err := json.Marshal(checkpointAnswerBody{
		QuestionID: questionID, ChoiceID: choiceID, ExpectedContentVersion: version,
	})
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// servedChoiceIDs reads the ids a learner is actually given, from the public
// GET, and the right one from the server-side key.
func servedChoiceIDs(t *testing.T, questionID string) (version, correct, wrong string) {
	t.Helper()
	var served ContentCheckpoint
	if err := json.Unmarshal(getPublic(t, answerQuestItem(), "/api/content/checkpoints/"+answerQuestID), &served); err != nil {
		t.Fatal(err)
	}
	key := mustCheckpoint(t, answerQuestItem())
	for _, question := range key.Questions {
		if question.ID != questionID {
			continue
		}
		for _, choice := range question.Choices {
			if choice.IsCorrect {
				correct = choice.ID
			}
		}
	}
	for _, question := range served.Questions {
		if question.ID != questionID {
			continue
		}
		offered := false
		for _, choice := range question.Choices {
			if choice.IsCorrect {
				t.Fatalf("public payload leaked the key for %s", questionID)
			}
			if choice.ID == correct {
				offered = true
			} else if wrong == "" {
				wrong = choice.ID
			}
		}
		if !offered {
			t.Fatalf("public payload does not offer the keyed choice %q", correct)
		}
	}
	if correct == "" || wrong == "" {
		t.Fatalf("no choices resolved for %s", questionID)
	}
	return served.ContentVersion, correct, wrong
}

func TestCheckpointAnswerJudgesOnePatternQuestPick(t *testing.T) {
	version, correct, wrong := servedChoiceIDs(t, "q1")
	tests := []struct {
		name        string
		choiceID    string
		wantCorrect bool
	}{
		{name: "correct pick", choiceID: correct, wantCorrect: true},
		{name: "wrong pick", choiceID: wrong, wantCorrect: false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := withOpenCatalogEngine(NewHandler(&stubStore{item: answerQuestItem()}, stubAuth{}))
			rec := postCheckpointAnswer(t, h, answerQuestID, answerBody(t, "q1", tt.choiceID, &version))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Cache-Control"); got != "private, no-store" {
				t.Fatalf("Cache-Control = %q", got)
			}
			var got checkpointAnswerVerdict
			if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
				t.Fatal(err)
			}
			want := checkpointAnswerVerdict{
				Correct: tt.wantCorrect, CorrectChoiceID: correct,
				Explain:        "Shrink from the left while the window is invalid.",
				ContentVersion: version,
			}
			if got != want {
				t.Fatalf("verdict = %+v, want %+v", got, want)
			}
		})
	}
}

func TestCheckpointAnswerAcceptsAnOmittedVersion(t *testing.T) {
	_, correct, _ := servedChoiceIDs(t, "q2")
	h := withOpenCatalogEngine(NewHandler(&stubStore{item: answerQuestItem()}, stubAuth{}))
	rec := postCheckpointAnswer(t, h, answerQuestID, answerBody(t, "q2", correct, nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"correct":true`) {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
}

func TestCheckpointAnswerRefusals(t *testing.T) {
	version, correct, _ := servedChoiceIDs(t, "q1")
	stale := "1.0.0+stale"
	open := func(item *ContentItem) *Handler {
		return withOpenCatalogEngine(NewHandler(&stubStore{item: item}, stubAuth{}))
	}
	tests := []struct {
		name    string
		handler *Handler
		id      string
		body    string
		want    int
		message string
	}{
		{
			name: "version conflict", handler: open(answerQuestItem()), id: answerQuestID,
			body: answerBody(t, "q1", correct, &stale),
			want: http.StatusConflict, message: checkpointAnswerChangedMessage,
		},
		{
			name: "unknown question", handler: open(answerQuestItem()), id: answerQuestID,
			body: answerBody(t, "q9", correct, &version),
			want: http.StatusConflict, message: checkpointAnswerChangedMessage,
		},
		{
			name: "unknown choice", handler: open(answerQuestItem()), id: answerQuestID,
			body: answerBody(t, "q1", "q1#0", &version),
			want: http.StatusConflict, message: checkpointAnswerChangedMessage,
		},
		{
			// A choice another question offers is not a choice of this one.
			name: "choice of another question", handler: open(answerQuestItem()), id: answerQuestID,
			body: func() string {
				_, other, _ := servedChoiceIDs(t, "q2")
				return answerBody(t, "q1", other, &version)
			}(),
			want: http.StatusConflict, message: checkpointAnswerChangedMessage,
		},
		{
			name: "graded course checkpoint", id: "arrays-checkpoint",
			handler: open(choiceIDsItem("arrays-checkpoint", "2.0.0", choiceIDsQuizBody)),
			body: func() string {
				cp := mustCheckpoint(t, choiceIDsItem("arrays-checkpoint", "2.0.0", choiceIDsQuizBody))
				return answerBody(t, "q1", cp.Questions[0].Choices[0].ID, nil)
			}(),
			want: http.StatusNotFound, message: "pattern quest not found",
		},
		{
			name: "unpublished quest", id: answerQuestID,
			handler: open(&ContentItem{
				ID: answerQuestID, CourseID: "arrays", Kind: "quiz",
				LessonBody: json.RawMessage(choiceIDsQuizBody),
			}),
			body: answerBody(t, "q1", correct, &version),
			want: http.StatusNotFound, message: "pattern quest not found",
		},
		{
			name: "missing quest", handler: open(nil), id: answerQuestID,
			body: answerBody(t, "q1", correct, &version),
			want: http.StatusNotFound, message: "pattern quest not found",
		},
		{
			// No entitlement engine locks every item, as the GET route does.
			name: "locked viewer", id: answerQuestID,
			handler: NewHandler(&stubStore{item: answerQuestItem()}, stubAuth{}),
			body:    answerBody(t, "q1", correct, &version),
			want:    http.StatusPaymentRequired, message: "upgrade required",
		},
		{
			name: "missing choice", handler: open(answerQuestItem()), id: answerQuestID,
			body: `{"questionId":"q1","choiceId":" "}`,
			want: http.StatusBadRequest, message: "questionId and choiceId are required",
		},
		{
			name: "unknown field", handler: open(answerQuestItem()), id: answerQuestID,
			body: `{"questionId":"q1","choiceId":"x","answers":{"q1":"x"}}`,
			want: http.StatusBadRequest, message: "invalid json",
		},
		{
			name: "trailing document", handler: open(answerQuestItem()), id: answerQuestID,
			body: `{"questionId":"q1","choiceId":"x"}{}`,
			want: http.StatusBadRequest, message: "invalid json",
		},
		{
			name: "oversized id", handler: open(answerQuestItem()), id: answerQuestID,
			body: answerBody(t, "q1", strings.Repeat("a", checkpointAnswerMaxField+1), nil),
			want: http.StatusBadRequest, message: "answer fields are too long",
		},
		{
			name: "oversized body", handler: open(answerQuestItem()), id: answerQuestID,
			body: `{"questionId":"q1","choiceId":"` + strings.Repeat("a", checkpointAnswerMaxBody) + `"}`,
			want: http.StatusRequestEntityTooLarge, message: "request too large",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := postCheckpointAnswer(t, tt.handler, tt.id, tt.body)
			if rec.Code != tt.want {
				t.Fatalf("status = %d, want %d body=%s", rec.Code, tt.want, rec.Body.String())
			}
			var got map[string]any
			if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
				t.Fatal(err)
			}
			if got["error"] != tt.message {
				t.Fatalf("error = %v, want %q", got["error"], tt.message)
			}
			for _, leaked := range []string{"correctChoiceId", "explain", "correct"} {
				if _, present := got[leaked]; present {
					t.Fatalf("refusal carried %q: %v", leaked, got)
				}
			}
		})
	}
}

// The locked refusal names the lock the same way the GET payload does, so a
// client can route it to its sign-in or upgrade prompt.
func TestCheckpointAnswerLockedRefusalCarriesTheUnlockHint(t *testing.T) {
	_, correct, _ := servedChoiceIDs(t, "q1")
	h := NewHandler(&stubStore{item: answerQuestItem()}, stubAuth{})
	rec := postCheckpointAnswer(t, h, answerQuestID, answerBody(t, "q1", correct, nil))
	var got struct {
		Locked bool            `json:"locked"`
		Unlock json.RawMessage `json:"unlock"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusPaymentRequired || !got.Locked || len(got.Unlock) == 0 {
		t.Fatalf("status = %d locked=%v unlock=%s", rec.Code, got.Locked, got.Unlock)
	}
}
