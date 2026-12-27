package interview

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func joinAs(t *testing.T, store *admissionStore, displayName string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "guest-9", IsAnonymous: true}})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/interviews/token/invite/join-request",
		strings.NewReader(`{"displayName":"`+displayName+`"}`))
	req.SetPathValue("token", "invite")
	h.handleJoinRequest(rec, req)
	return rec
}

// A guest's name goes onto the host's admit roster, so it gets the shared
// display-name rule: an RLO override would reorder rendered text, and a
// name of only invisible characters waited with no visible name.
func TestJoinRequestNormalizesTheGuestName(t *testing.T) {
	store := &admissionStore{session: waitingRoomSession("owner-1")}
	rec := joinAs(t, store, "Ada\u202enimda\\u0000")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	if got := store.participants["guest-9"].DisplayName; got != "Adanimda" {
		t.Fatalf("stored name = %q, want the override and NUL dropped", got)
	}

	invisible := &admissionStore{session: waitingRoomSession("owner-1")}
	if rec := joinAs(t, invisible, "\u200b\u2060"); rec.Code != http.StatusBadRequest {
		t.Fatalf("invisible-only name: status = %d, want 400", rec.Code)
	}
}

// Text columns refuse NUL: a title or notes autosave carrying one answered 500.
func TestInterviewTextFieldsDropNUL(t *testing.T) {
	if got := sanitizeInterviewTitle("Sys\x00 design"); got != "Sys design" {
		t.Fatalf("title = %q", got)
	}
	h, store := drainHandler(true)
	rec := patchSession(h, `{"notes":"strong\u0000 on graphs","recommendation":"hire\u0000"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	p := store.lastPatch
	if p.Notes == nil || *p.Notes != "strong on graphs" || p.Recommendation == nil || *p.Recommendation != "hire" {
		t.Fatalf("patch = notes %v recommendation %v", p.Notes, p.Recommendation)
	}
}

// jsonb refuses \u0000 and half a surrogate pair, which JSON.stringify writes
// for a NUL or a cut emoji on the board or in the brief: every autosave of that
// board answered 500. They reach the store in a form jsonb takes.
func TestInterviewJSONFieldsAreMadeStorable(t *testing.T) {
	h, store := drainHandler(true)
	rec := patchSession(h, `{"canvas":{"nodes":[{"t":"a\u0000b \ud83d"}]},"brief":{"role":"x\u0000"}}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	p := store.lastPatch
	if want := `{"nodes":[{"t":"ab ` + "�" + `"}]}`; string(p.Canvas) != want {
		t.Fatalf("canvas = %s, want %s", p.Canvas, want)
	}
	if string(p.Brief) != `{"role":"x"}` {
		t.Fatalf("brief = %s", p.Brief)
	}
}
