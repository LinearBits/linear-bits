package learning

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type guestImportProfileAuth struct{ profile *identitykit.Profile }

func (a guestImportProfileAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}

// B2: an account merges a guest device within the window after signup; the
// window runs from the later of creation and email verification.
func TestGuestImportWindow(t *testing.T) {
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	old := now.Add(-60 * 24 * time.Hour)
	recent := now.Add(-time.Hour)
	for name, tc := range map[string]struct {
		profile *identitykit.Profile
		open    bool
	}{
		"new account":                  {&identitykit.Profile{CreatedAt: recent}, true},
		"old account":                  {&identitykit.Profile{CreatedAt: old}, false},
		"old guest verified just now":  {&identitykit.Profile{CreatedAt: old, EmailVerifiedAt: &recent}, true},
		"edge of the window":           {&identitykit.Profile{CreatedAt: now.Add(-guestImportWindow)}, true},
		"no creation time (test fake)": {&identitykit.Profile{}, true},
	} {
		if got := guestImportWindowOpen(tc.profile, now); got != tc.open {
			t.Errorf("%s: open=%v want %v", name, got, tc.open)
		}
	}

	store := &guestImportDurableStore{}
	h := NewHandler(store, guestImportProfileAuth{profile: &identitykit.Profile{ID: "learner-1", CreatedAt: time.Now().Add(-60 * 24 * time.Hour)}})
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{"bookmarks":["two-sum"]}`)))
	if rec.Code != http.StatusConflict || store.called {
		t.Fatalf("import outside the window: status=%d wrote=%v", rec.Code, store.called)
	}
}

// B2: an import without an Idempotency-Key still goes through the replay
// importer under a server key, so the once-per-account rule sees it.
func TestUnkeyedGuestImportIsRecorded(t *testing.T) {
	store := &guestImportDurableStore{}
	h := NewHandler(store, guestImportTestAuth{})
	rec := httptest.NewRecorder()
	h.handleGuestImport(rec, httptest.NewRequest(http.MethodPost, "/api/learning/guest-import", strings.NewReader(`{"bookmarks":["two-sum"]}`)))
	if rec.Code != http.StatusOK || len(store.replays) != 1 {
		t.Fatalf("status=%d replays=%d, want one recorded import", rec.Code, len(store.replays))
	}
	for slot := range store.replays {
		if !strings.Contains(slot, "\x00server:") {
			t.Fatalf("unkeyed import recorded under %q", slot)
		}
	}
}
