package admin

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestParseStaffNote(t *testing.T) {
	if got, err := parseStaffNote("  Refund promised on call.  \n"); err != nil || got != "Refund promised on call." {
		t.Fatalf("parseStaffNote = %q, %v", got, err)
	}
	for _, raw := range []string{"", "   \n\t"} {
		if _, err := parseStaffNote(raw); err == nil {
			t.Errorf("%q: want an empty-note error", raw)
		}
	}
	if _, err := parseStaffNote(strings.Repeat("é", maxStaffNoteRunes)); err != nil {
		t.Errorf("2,000 characters must pass (bytes are not characters): %v", err)
	}
	if _, err := parseStaffNote(strings.Repeat("a", maxStaffNoteRunes+1)); err == nil {
		t.Error("2,001 characters: want an error")
	}
}

func TestPasswordResetRefusal(t *testing.T) {
	admin := &identitykit.Profile{AdminRole: identitykit.RoleAdmin}
	ok := passwordResetTarget{AccountStatus: "active", HasEmail: true, HasPassword: true}
	if r := passwordResetRefusal(admin, ok); r != nil {
		t.Fatalf("eligible account refused: %+v", r)
	}
	cases := []struct {
		name   string
		mutate func(*passwordResetTarget)
		status int
	}{
		{"outranked", func(t *passwordResetTarget) { t.AdminRole = identitykit.RoleOwner; t.IsAnonymous = true }, http.StatusForbidden},
		{"anonymized", func(t *passwordResetTarget) { t.IsAnonymous = true }, http.StatusConflict},
		{"suspended", func(t *passwordResetTarget) { t.AccountStatus = "suspended" }, http.StatusConflict},
		{"no email", func(t *passwordResetTarget) { t.HasEmail = false }, http.StatusConflict},
		{"oauth only", func(t *passwordResetTarget) { t.HasPassword = false }, http.StatusConflict},
	}
	for _, tc := range cases {
		target := ok
		tc.mutate(&target)
		r := passwordResetRefusal(admin, target)
		if r == nil || r.Status != tc.status || r.Message == "" {
			t.Errorf("%s: refusal = %+v, want status %d with a reason", tc.name, r, tc.status)
		}
	}
}

func encodeSession(t *testing.T, values map[string]interface{}) []byte {
	t.Helper()
	b, err := scs.GobCodec{}.Encode(time.Now().Add(time.Hour), values)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestDecodeSessionOwner(t *testing.T) {
	id := "33333333-3333-4333-8333-333333333333"
	blob := encodeSession(t, map[string]interface{}{sessionKeyProfile: id, sessionKeyEpoch: 4})
	// liveSessionsFor prefilters rows with position(id in data): gob must keep
	// the id string as contiguous bytes for that to find the row.
	if !bytes.Contains(blob, []byte(id)) {
		t.Fatal("gob payload does not contain the profile id bytes; the SQL prefilter would miss it")
	}
	owner, epoch, imp, ok := decodeSessionOwner(blob)
	if !ok || owner != id || epoch != 4 || imp {
		t.Fatalf("decode = %q %d %v %v", owner, epoch, imp, ok)
	}
	_, _, imp, ok = decodeSessionOwner(encodeSession(t, map[string]interface{}{
		sessionKeyProfile: id, sessionKeyEpoch: 1, sessionKeyImpersonator: "admin",
	}))
	if !ok || !imp {
		t.Fatal("an impersonation session must decode as impersonated")
	}
	if _, _, _, ok := decodeSessionOwner(encodeSession(t, map[string]interface{}{})); ok {
		t.Fatal("a guest session without a profile is not an account session")
	}
	if _, _, _, ok := decodeSessionOwner([]byte("not gob")); ok {
		t.Fatal("garbage must not decode")
	}
}

func TestSessionPublicIDNeverEchoesTheToken(t *testing.T) {
	token := "secret-session-token-value"
	id := sessionPublicID(token)
	if !sessionPublicIDPattern.MatchString(id) {
		t.Fatalf("id %q does not match the route pattern", id)
	}
	if strings.Contains(token, id) || strings.Contains(id, token[:8]) {
		t.Fatalf("id %q leaks the token", id)
	}
	if sessionPublicID(token) != id {
		t.Fatal("id must be stable for one token")
	}
}

// Password reset is a credential operation: legacy support holds users:manage
// through the legacy map but must not reach it, exactly like credential revoke.
func TestPasswordResetRefusesLegacySupport(t *testing.T) {
	mux := accessMux(identitykit.RoleSupport, "support@linearbits.com")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost,
		"/api/admin/users/11111111-1111-4111-8111-111111111111/password-reset", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("support = %d, want 403", rec.Code)
	}
}

// The sessions list is a read: a users:view grant clears the gate, no grant
// does not.
func TestUserSessionsListFollowsTheReadGrant(t *testing.T) {
	path := "/api/admin/users/11111111-1111-4111-8111-111111111111/sessions"
	viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleUsers: identitykit.GrantView})
	rec := httptest.NewRecorder()
	viewer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code == http.StatusForbidden {
		t.Fatal("users:view = 403, want the request to reach the handler")
	}
	outsider := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleFlags: identitykit.GrantManage})
	rec = httptest.NewRecorder()
	outsider.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("no users grant = %d, want 403", rec.Code)
	}
}

func TestRevokeSessionRejectsAMalformedSessionID(t *testing.T) {
	mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleUsers: identitykit.GrantManage})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete,
		"/api/admin/users/11111111-1111-4111-8111-111111111111/sessions/NOT-A-HASH", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("malformed session id = %d, want 400", rec.Code)
	}
}

func TestDecodeSessionImpersonator(t *testing.T) {
	targetID := "33333333-3333-4333-8333-333333333333"
	adminID := "44444444-4444-4444-8444-444444444444"
	blob := encodeSession(t, map[string]interface{}{
		sessionKeyProfile:      targetID,
		sessionKeyEpoch:        2,
		sessionKeyImpersonator: adminID,
		sessionKeyImpEpoch:     7,
	})
	imp, impEpoch, ok := decodeSessionImpersonator(blob)
	if !ok || imp != adminID || impEpoch != 7 {
		t.Fatalf("decodeSessionImpersonator = %q %d %v, want %q 7 true", imp, impEpoch, ok, adminID)
	}
	normalBlob := encodeSession(t, map[string]interface{}{
		sessionKeyProfile: targetID,
		sessionKeyEpoch:   2,
	})
	if _, _, ok := decodeSessionImpersonator(normalBlob); ok {
		t.Fatal("ordinary session without impersonator_id must not decode as impersonator session")
	}
}

func TestOwnerViewAsSessionIsHiddenFromLowerTiers(t *testing.T) {
	records := []sessionRecord{
		{token: "own", userSession: userSession{ID: "aaaaaaaaaaaaaaaa"}},
		{token: "view-as", userSession: userSession{ID: "bbbbbbbbbbbbbbbb", Impersonated: true}},
	}
	for _, actor := range []*identitykit.Profile{
		{ID: "admin-1", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModuleUsers: identitykit.GrantManage}},
		{ID: "support-1", AdminRole: identitykit.RoleSupport},
	} {
		got := sessionsVisibleTo(actor, records)
		if len(got) != 1 || got[0].Impersonated {
			t.Fatalf("%s sees %+v; want only the member's own session", actor.AdminRole, got)
		}
	}
	if got := sessionsVisibleTo(&identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner}, records); len(got) != 2 {
		t.Fatalf("owner sees %d sessions, want 2", len(got))
	}
	if len(records) != 2 || !records[1].Impersonated {
		t.Fatal("filter must not rewrite the caller's slice")
	}
}

func TestAnonymizeRefusal(t *testing.T) {
	admin := &identitykit.Profile{ID: "admin-1", AdminRole: identitykit.RoleAdmin}
	owner := &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner}
	count := func(n int) func() (int, error) {
		return func() (int, error) { return n, nil }
	}

	// Non-owner admin cannot anonymize a platform owner (403 Forbidden, not 409).
	if r, err := anonymizeRefusal(admin, accountTarget{IsAdmin: true, AdminRole: identitykit.RoleOwner}, count(1), count(1)); err != nil || r == nil || r.Status != http.StatusForbidden {
		t.Fatalf("admin targeting owner = %+v, %v, want 403", r, err)
	}
	// Already anonymous refused with 409.
	if r, err := anonymizeRefusal(owner, accountTarget{IsAnonymous: true}, count(1), count(1)); err != nil || r == nil || r.Status != http.StatusConflict {
		t.Fatalf("already anonymous = %+v, %v, want 409", r, err)
	}
	// Last active platform owner refused even if grant-limited full admins exist (countFullAdmins = 2, countOwners = 0).
	if r, err := anonymizeRefusal(owner, accountTarget{IsAdmin: true, AdminRole: identitykit.RoleOwner}, count(2), count(0)); err != nil || r == nil || r.Status != http.StatusConflict || !strings.Contains(r.Message, "last active platform owner") {
		t.Fatalf("last active platform owner = %+v, %v, want 409 last active platform owner", r, err)
	}
	// Another active platform owner can be anonymized when countOwners > 0.
	if r, err := anonymizeRefusal(owner, accountTarget{IsAdmin: true, AdminRole: identitykit.RoleOwner}, count(1), count(1)); err != nil || r != nil {
		t.Fatalf("second platform owner with surviving owner refused: %+v, %v", r, err)
	}
}

func TestSessionMatchesProfile(t *testing.T) {
	targetID := "33333333-3333-4333-8333-333333333333"
	adminID := "44444444-4444-4444-8444-444444444444"

	own := encodeSession(t, map[string]interface{}{sessionKeyProfile: targetID, sessionKeyEpoch: 3})
	if imp, ok := sessionMatchesProfile(own, targetID, 3); !ok || imp {
		t.Fatalf("own active session = (%v, %v), want (false, true)", imp, ok)
	}
	if _, ok := sessionMatchesProfile(own, targetID, 4); ok {
		t.Fatal("stale session epoch must not match")
	}

	viewAs := encodeSession(t, map[string]interface{}{
		sessionKeyProfile:      targetID,
		sessionKeyEpoch:        2,
		sessionKeyImpersonator: adminID,
		sessionKeyImpEpoch:     5,
	})
	if imp, ok := sessionMatchesProfile(viewAs, targetID, 2); !ok || !imp {
		t.Fatalf("impersonated target session = (%v, %v), want (true, true)", imp, ok)
	}
	if imp, ok := sessionMatchesProfile(viewAs, adminID, 5); !ok || !imp {
		t.Fatalf("impersonator active session = (%v, %v), want (true, true)", imp, ok)
	}
	if _, ok := sessionMatchesProfile(viewAs, adminID, 6); ok {
		t.Fatal("stale impersonator epoch must not match")
	}
}
