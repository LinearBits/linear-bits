package profile

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestRegister(t *testing.T) {
	mux := http.NewServeMux()
	// This ensures the Handler struct implements the Register method and doesn't panic
	h := &Handler{}
	h.Register(mux)
}

func TestValidProfileSettingsProgrammingLanguage(t *testing.T) {
	tests := []struct {
		name     string
		settings map[string]any
		valid    bool
	}{
		{name: "absent", settings: map[string]any{}, valid: true},
		{name: "go", settings: map[string]any{"programmingLanguage": "go"}, valid: true},
		{name: "python", settings: map[string]any{"programmingLanguage": "python"}, valid: true},
		{name: "java", settings: map[string]any{"programmingLanguage": "java"}, valid: true},
		{name: "unsupported", settings: map[string]any{"programmingLanguage": "rust"}, valid: false},
		{name: "wrong type", settings: map[string]any{"programmingLanguage": 1}, valid: false},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := validProfileSettings(test.settings); got != test.valid {
				t.Fatalf("validProfileSettings() = %v, want %v", got, test.valid)
			}
		})
	}
}

// nameRecorder remembers what PATCH /api/profiles/me asked the store to write.
type nameRecorder struct {
	Store
	calls                   int
	displayName, avatarSeed *string
	returnProfile           *identitykit.Profile
}

func (s *nameRecorder) UpdateProfile(_ context.Context, id string, displayName, avatarSeed *string) (*identitykit.Profile, error) {
	s.calls++
	s.displayName, s.avatarSeed = displayName, avatarSeed
	if s.returnProfile != nil {
		return s.returnProfile, nil
	}
	return &identitykit.Profile{ID: id}, nil
}

type profileUpdateAuth struct{ profile identitykit.Profile }

func (a profileUpdateAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &a.profile, 0, ""
}

func patchMe(t *testing.T, store Store, body map[string]string) int {
	t.Helper()
	body["expected_profile_id"] = "11111111-1111-4111-8111-111111111111"
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPatch, "/api/profiles/me", strings.NewReader(string(raw)))
	w := httptest.NewRecorder()
	NewHandler(store, integrationAuth{}).handleUpdateMe(w, r)
	return w.Code
}

// display_name and avatar_seed are shown to every visitor of a public page, so a
// signed-in account must not be able to make them megabytes long.
func TestPatchMeBoundsAndCleansTheDisplayNameAndSeed(t *testing.T) {
	store := &nameRecorder{}
	huge := strings.Repeat("N", 4_000)
	if code := patchMe(t, store, map[string]string{
		"display_name": " \x00\n" + huge + "\t ", "avatar_seed": strings.Repeat("S", 4_000),
	}); code != http.StatusOK {
		t.Fatalf("status=%d", code)
	}
	if store.displayName == nil || store.avatarSeed == nil {
		t.Fatalf("the update did not reach the store: name=%s seed=%s", show(store.displayName), show(store.avatarSeed))
	}
	if got := utf8.RuneCountInString(*store.displayName); got != identitykit.MaxDisplayNameRunes {
		t.Errorf("stored display_name has %d runes, want it clipped to %d", got, identitykit.MaxDisplayNameRunes)
	}
	if got := utf8.RuneCountInString(*store.avatarSeed); got != identitykit.MaxAvatarSeedRunes {
		t.Errorf("stored avatar_seed has %d runes, want it clipped to %d", got, identitykit.MaxAvatarSeedRunes)
	}
	if strings.ContainsAny(*store.displayName, "\x00\n\t ") {
		t.Errorf("control characters or padding survived: %q", *store.displayName)
	}
}

// Clipping happens after decoding, so the body itself has to be bounded or a
// signed-in account can make the server buffer megabytes per request.
func TestPatchMeRejectsAnOversizedBodyBeforeWriting(t *testing.T) {
	store := &nameRecorder{}
	if code := patchMe(t, store, map[string]string{
		"display_name": strings.Repeat("N", 1_500_000),
	}); code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d want 413", code)
	}
	if store.calls != 0 {
		t.Fatal("an oversized update reached the store")
	}
}

func TestPatchMeLeavesAnOmittedFieldAlone(t *testing.T) {
	store := &nameRecorder{}
	if code := patchMe(t, store, map[string]string{"display_name": "  Ada   "}); code != http.StatusOK {
		t.Fatalf("status=%d", code)
	}
	if store.displayName == nil || *store.displayName != "Ada" {
		t.Errorf("display_name = %s, want it trimmed to Ada", show(store.displayName))
	}
	if store.avatarSeed != nil {
		t.Errorf("avatar_seed = %q was written although the request omitted it", *store.avatarSeed)
	}
}

func TestPatchMeRejectsUnknownAndEmptyUpdates(t *testing.T) {
	for _, body := range []map[string]string{
		{},
		{"is_anonymous": "false"},
		{"display_name": "   "},
		{"display_name": "\x00\u202E\n"},
	} {
		store := &nameRecorder{}
		if code := patchMe(t, store, body); code != http.StatusBadRequest {
			t.Fatalf("body=%v status=%d want 400", body, code)
		}
		if store.calls != 0 {
			t.Fatalf("body=%v reached the store", body)
		}
	}
}

func TestPatchMeRejectsStaleAccountBeforeWriting(t *testing.T) {
	for _, test := range []struct {
		name, body string
		status     int
	}{
		{"missing account", `{"display_name":"Ada"}`, http.StatusBadRequest},
		{"different account", `{"expected_profile_id":"22222222-2222-4222-8222-222222222222","display_name":"Ada"}`, http.StatusConflict},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &nameRecorder{}
			req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me", strings.NewReader(test.body))
			rec := httptest.NewRecorder()
			NewHandler(store, integrationAuth{}).handleUpdateMe(rec, req)
			if rec.Code != test.status || store.calls != 0 {
				t.Fatalf("status=%d store calls=%d, want status=%d and no write", rec.Code, store.calls, test.status)
			}
		})
	}
}

func TestPatchMePreservesHydratedAccountFlags(t *testing.T) {
	id := "11111111-1111-4111-8111-111111111111"
	verifiedAt := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	store := &nameRecorder{returnProfile: &identitykit.Profile{ID: id, DisplayName: "Ada", IsAdmin: true}}
	h := NewHandler(store, profileUpdateAuth{profile: identitykit.Profile{
		ID: id, IsAdmin: true, IsTest: true, TermsVersion: "2026-10",
		AdminModules: map[string]string{"content": "manage"}, EmailVerifiedAt: &verifiedAt,
	}})
	req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me", strings.NewReader(`{"expected_profile_id":"11111111-1111-4111-8111-111111111111","display_name":"Ada"}`))
	rec := httptest.NewRecorder()
	h.handleUpdateMe(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var got identitykit.Profile
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.DisplayName != "Ada" || got.AdminModules["content"] != "manage" ||
		got.EmailVerifiedAt == nil || !got.EmailVerifiedAt.Equal(verifiedAt) || !got.IsTest ||
		got.TermsVersion != "2026-10" {
		t.Fatalf("updated profile lost account fields: %+v", got)
	}
}

type invalidatingUpdateAuth struct {
	profileUpdateAuth
	invalidated []string
}

func (a *invalidatingUpdateAuth) InvalidateAuthCache(pid string) {
	a.invalidated = append(a.invalidated, pid)
}

// /api/auth/me answers from the auth cache, so a rename that leaves it warm
// shows the old name on the next reload.
func TestPatchMeDropsTheCachedAuthProfile(t *testing.T) {
	id := "11111111-1111-4111-8111-111111111111"
	auth := &invalidatingUpdateAuth{profileUpdateAuth: profileUpdateAuth{profile: identitykit.Profile{ID: id}}}
	h := NewHandler(&nameRecorder{returnProfile: &identitykit.Profile{ID: id, DisplayName: "Ada"}}, auth)
	req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me", strings.NewReader(`{"expected_profile_id":"11111111-1111-4111-8111-111111111111","display_name":"Ada"}`))
	rec := httptest.NewRecorder()
	h.handleUpdateMe(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(auth.invalidated) != 1 || auth.invalidated[0] != id {
		t.Fatalf("auth cache invalidations = %v, want [%s]", auth.invalidated, id)
	}
}
