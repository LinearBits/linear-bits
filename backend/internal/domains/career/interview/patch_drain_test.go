package interview

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func patchSession(h *Handler, body string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/interviews/session-1", strings.NewReader(body)))
	return rec
}

// Turning the flag off mid-debrief must not drop the notes autosave or block
// the host from closing the guest link; anything else still drains.
func TestInterviewPatchDebriefAndLinkOffSurviveTheDrain(t *testing.T) {
	for _, body := range []string{
		`{"notes":"strong on graphs","rubric":{"algo":4},"recommendation":"hire"}`,
		`{"guestLinkEnabled":false}`,
	} {
		h, store := drainHandler(false)
		rec := patchSession(h, body)
		if rec.Code != http.StatusOK || store.updated != 1 {
			t.Errorf("%s: status=%d updates=%d body=%s; want the write to land", body, rec.Code, store.updated, rec.Body.String())
		}
	}
	for _, body := range []string{
		`{"notes":"n","title":"x"}`,
		`{"guestLinkEnabled":true}`,
		`{"brief":{"role":"SWE"}}`,
	} {
		h, store := drainHandler(false)
		rec := patchSession(h, body)
		if rec.Code != http.StatusServiceUnavailable || store.updated != 0 {
			t.Errorf("%s: status=%d updates=%d; want the drain refusal", body, rec.Code, store.updated)
		}
	}
}

func TestInterviewPatchTreatsJSONNullAsAbsent(t *testing.T) {
	h, store := drainHandler(true)
	rec := patchSession(h, `{"brief":null,"questions":null,"rubric":null,"timeline":null,"settings":null,"canvas":null,"notes":"n"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	p := store.lastPatch
	if p.Brief != nil || p.Questions != nil || p.Rubric != nil || p.Timeline != nil || p.Settings != nil || p.Canvas != nil {
		t.Fatalf("a JSON null reached the store as a value: %+v", p)
	}
}
