package content

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// Postgres text and jsonb refuse \u0000, and jsonb a lone surrogate escape.
func TestDecodeJSONDropsWhatPostgresRefuses(t *testing.T) {
	body := `{"title":"Two\u0000 Sum","lessonBody":{"blocks":[{"html":"<p>a\u0000b</p>","note":"x\ud83dy"}]}}`
	var in ItemInput
	rec := httptest.NewRecorder()
	if !decodeJSON(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body)), &in) {
		t.Fatalf("decode refused: %d %s", rec.Code, rec.Body.String())
	}
	if in.Title == nil || *in.Title != "Two Sum" {
		t.Fatalf("title = %v", in.Title)
	}
	lesson := string(in.LessonBody)
	if strings.Contains(lesson, `\u0000`) || strings.Contains(lesson, `\ud83d`) || !json.Valid(in.LessonBody) {
		t.Fatalf("lesson body still carries an escape jsonb refuses: %s", lesson)
	}

	for _, bad := range []string{`{"title":"a"} {}`, `{"title":`, `{"title":1}`} {
		rec := httptest.NewRecorder()
		if decodeJSON(rec, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(bad)), &ItemInput{}) ||
			rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: decoded=%d, want 400", bad, rec.Code)
		}
	}
}
