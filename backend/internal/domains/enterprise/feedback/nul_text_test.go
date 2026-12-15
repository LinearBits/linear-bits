package feedback

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Postgres text columns refuse NUL, so a reply, note or resolution carrying one
// answered 500 and the text was lost. Newlines in a reply are kept.
func TestReplyNoteAndResolutionDropNUL(t *testing.T) {
	body, ok := normalizeReplyBody("line one\x00\nline two")
	if !ok || strings.ContainsRune(body, 0) || body != "line one\nline two" {
		t.Fatalf("reply body = %q ok=%v", body, ok)
	}
	q := buildUpdate(t, Patch{AdminNote: ptr("note\x00"), Resolution: ptr("fixed\x00")})
	for _, arg := range q.args {
		if s, isString := arg.(string); isString && strings.ContainsRune(s, 0) {
			t.Fatalf("NUL reached the update: %q in %v", s, q.args)
		}
	}
}

// jsonb refuses \u0000, so one NUL in a diagnostics value failed the whole
// report insert.
func TestNormalizeContextDropsNUL(t *testing.T) {
	got, err := normalizeContext(json.RawMessage(`{"a\u0000":"x\u0000y","n":[{"b":"\u0000"}]}`))
	if err != nil {
		t.Fatalf("normalizeContext: %v", err)
	}
	if strings.Contains(string(got), `\u0000`) {
		t.Fatalf("context kept a NUL: %s", got)
	}
	if string(got) != `{"a":"xy","n":[{"b":""}]}` {
		t.Fatalf("context = %s", got)
	}
}

// The column CHECK measures jsonb text, which prints ": " and ", ". A compact
// envelope under 16 KiB whose jsonb text is over it failed the insert.
func TestNormalizeContextMeasuresJSONBText(t *testing.T) {
	zeros := strings.TrimSuffix(strings.Repeat("0,", 7000), ",")
	raw := `{"a":[` + zeros + `]}`
	if len(raw) > maxContextBytes {
		t.Fatalf("fixture must fit the compact cap: %d", len(raw))
	}
	if _, err := normalizeContext(json.RawMessage(raw)); err == nil {
		t.Fatal("accepted a context whose jsonb text exceeds the column check")
	}
	if got := jsonbTextBytes([]byte(`{"a":"x,y:z","b":[1,2]}`)); got != len(`{"a": "x,y:z", "b": [1, 2]}`) {
		t.Fatalf("jsonbTextBytes = %d", got)
	}
	if _, err := normalizeContext(json.RawMessage(`{"route":"/learn","n":[1,2,3]}`)); err != nil {
		t.Fatalf("small context refused: %v", err)
	}
}

func TestSavedReplyBodyDropsNUL(t *testing.T) {
	store := &workflowStub{stubStore: &stubStore{}}
	h := adminHandler(store, identitykit.RoleOwner)
	rr := serve(t, h, jsonRequest(t, http.MethodPost, "/api/admin/feedback/saved-replies",
		map[string]string{"title": "Thanks", "body": "We fixed\x00 it."}))
	if rr.Code != http.StatusCreated {
		t.Fatalf("status=%d body=%s", rr.Code, rr.Body.String())
	}
	if strings.Contains(rr.Body.String(), `\u0000`) {
		t.Fatalf("saved reply kept a NUL: %s", rr.Body.String())
	}
}
