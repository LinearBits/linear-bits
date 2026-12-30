package auth

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type guestTrackingStore struct {
	*mockAuthStore
	creates int
}

func (s *guestTrackingStore) CreateGuest(context.Context) (*identitykit.GuestSession, error) {
	s.creates++
	p := &identitykit.Profile{ID: "guest-created", IsAnonymous: true}
	s.byID[p.ID] = p
	return &identitykit.GuestSession{ProfileID: p.ID, Profile: *p}, nil
}

func TestGuestReusesValidSession(t *testing.T) {
	for _, tc := range []struct {
		name        string
		profile     *identitykit.Profile
		cookieEpoch int
		wantStatus  int
		wantID      string
		wantCreates int
	}{
		{name: "signed-in account", profile: &identitykit.Profile{ID: "account-1"}, cookieEpoch: 1, wantStatus: http.StatusOK, wantID: "account-1"},
		{name: "existing guest", profile: &identitykit.Profile{ID: "guest-1", IsAnonymous: true}, cookieEpoch: 1, wantStatus: http.StatusOK, wantID: "guest-1"},
		{name: "revoked account", profile: &identitykit.Profile{ID: "account-1"}, cookieEpoch: 0, wantStatus: http.StatusOK, wantID: "guest-created", wantCreates: 1},
		{name: "suspended account", profile: &identitykit.Profile{ID: "account-1", AccountStatus: "suspended"}, cookieEpoch: 1, wantStatus: http.StatusForbidden},
		// Another device of an account its owner closed: erasure revokes every
		// session and leaves the row anonymous and suspended.
		{name: "erased account", profile: &identitykit.Profile{ID: "account-1", IsAnonymous: true, AccountStatus: "suspended"}, cookieEpoch: 0, wantStatus: http.StatusOK, wantID: "guest-created", wantCreates: 1},
		{name: "no session", wantStatus: http.StatusOK, wantID: "guest-created", wantCreates: 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &guestTrackingStore{mockAuthStore: newMockAuthStore()}
			manager := scs.New()
			handler := &Handler{profiles: store, sessions: manager}
			mux := http.NewServeMux()
			handler.Register(mux)
			wrapped := handler.SessionMiddleware(mux)
			req := httptest.NewRequest(http.MethodPost, "/api/auth/guest", nil)
			if tc.profile != nil {
				store.byID[tc.profile.ID] = tc.profile
				ctx, err := manager.Load(context.Background(), "")
				if err != nil {
					t.Fatal(err)
				}
				manager.Put(ctx, sessionProfileKey, tc.profile.ID)
				manager.Put(ctx, sessionEpochKey, tc.cookieEpoch)
				token, _, err := manager.Commit(ctx)
				if err != nil {
					t.Fatal(err)
				}
				req.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: token})
			}

			rec := httptest.NewRecorder()
			wrapped.ServeHTTP(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if store.creates != tc.wantCreates {
				t.Fatalf("created %d guests, want %d", store.creates, tc.wantCreates)
			}
			if got := rec.Header().Get("Set-Cookie"); (got != "") != (tc.wantCreates == 1) {
				t.Fatalf("Set-Cookie = %q, created %d guests", got, tc.wantCreates)
			}
			if tc.wantID != "" {
				var session identitykit.GuestSession
				if err := json.NewDecoder(rec.Body).Decode(&session); err != nil {
					t.Fatal(err)
				}
				if session.ProfileID != tc.wantID || session.Profile.ID != tc.wantID {
					t.Fatalf("session = %+v, want profile %q", session, tc.wantID)
				}
			}
		})
	}
}
