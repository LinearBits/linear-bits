//go:build integration

package admin

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

const (
	userOpsActorID  = "10000000-0000-4000-8000-000000000178"
	userOpsTargetID = "20000000-0000-4000-8000-000000000178"
)

type userOpsTestAuth struct{}

func (userOpsTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID: userOpsActorID, Email: "ops-admin@example.com",
		IsAdmin: true, AdminRole: "owner", AccountStatus: "active",
	}, 0, ""
}

func (userOpsTestAuth) StartImpersonation(context.Context, string) error { return nil }

// storageGrantSpy stands in for the provider revocation erasure must attempt.
// It records whether the account was still intact at revocation time, and
// fails one provider to prove an outage does not block the erasure.
type storageGrantSpy struct {
	pool         *pgxpool.Pool
	revoked      []string
	erasedAtCall bool
	failProvider string
}

// spyingErasure is the real erasure with storage grants revoked through the spy.
type spyingErasure struct {
	*profile.OperatorErasure
	grants profile.StorageGrantRevoker
}

func (e spyingErasure) RevokeStorageGrants(ctx context.Context, profileID string) {
	profile.RevokeStorageGrants(ctx, e.grants, profileID)
}

func (s *storageGrantSpy) ListStorageIntegrations(context.Context, string) ([]profile.StorageIntegrationStatus, error) {
	return []profile.StorageIntegrationStatus{
		{Provider: "google_drive", AuthKind: "oauth"},
		{Provider: "s3", AuthKind: "s3"},
		{Provider: "dropbox", AuthKind: "oauth"},
	}, nil
}

func (s *storageGrantSpy) DeleteStorageIntegrationSecure(ctx context.Context, profileID, provider string) error {
	s.revoked = append(s.revoked, provider)
	var anonymous bool
	if err := s.pool.QueryRow(ctx, `select is_anonymous from identity.users where id = $1`, profileID).Scan(&anonymous); err != nil || anonymous {
		s.erasedAtCall = true
	}
	if provider == s.failProvider {
		return errors.New("provider down")
	}
	return nil
}

func TestSameProfileIDUsesUUIDIdentity(t *testing.T) {
	if !sameProfileID("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa") {
		t.Fatal("equivalent UUID spellings must identify the same profile")
	}
	if sameProfileID("not-a-uuid", userOpsActorID) {
		t.Fatal("a malformed id must never match a profile")
	}
}

func TestResolvesFullAdminMatchesProfileRolePrecedence(t *testing.T) {
	for _, tc := range []struct {
		isAdmin bool
		role    string
		want    bool
	}{
		{isAdmin: true, role: "", want: true},
		{isAdmin: false, role: "admin", want: true},
		{isAdmin: true, role: "support", want: false},
		{isAdmin: true, role: "editor", want: false},
	} {
		if got := resolvesFullAdmin(tc.isAdmin, tc.role); got != tc.want {
			t.Fatalf("resolvesFullAdmin(%v, %q) = %v, want %v", tc.isAdmin, tc.role, got, tc.want)
		}
	}
}

func TestUserOpsReportUnavailableDatabase(t *testing.T) {
	db := closedTestDB()
	handler := NewHandler(db, profile.NewRepository(db, nil), nil, nil, userOpsTestAuth{}, WithClosureBilling(&recordingClosureBilling{}), TestOwnership(db))
	handler.erasure = profile.NewOperatorErasure(profile.NewRepository(db, testPrivacyPlan(t)), nil)
	mux := http.NewServeMux()
	handler.Register(mux)
	for _, tc := range []struct {
		method string
		action string
	}{
		{http.MethodPost, "force-logout"},
		{http.MethodPost, "impersonate"},
		{http.MethodPost, "anonymize"},
		{http.MethodGet, "activity"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, "/api/admin/users/"+userOpsTargetID+"/"+tc.action, nil))
		if rec.Code != http.StatusInternalServerError {
			t.Errorf("%s status = %d, body = %s", tc.action, rec.Code, rec.Body.String())
		}
	}
}

func TestAdjustXPValidatesRangeAndDatabase(t *testing.T) {
	db := closedTestDB()
	handler := NewHandler(db, nil, nil, nil, userOpsTestAuth{}, TestOwnership(db))
	mux := http.NewServeMux()
	handler.Register(mux)
	for _, tc := range []struct {
		body string
		want int
	}{
		{`{"delta":2147483648}`, http.StatusBadRequest},
		{`{"delta":-2147483648}`, http.StatusBadRequest},
		{`{"delta":1}`, http.StatusInternalServerError},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/admin/users/"+userOpsTargetID+"/xp", strings.NewReader(tc.body)))
		if rec.Code != tc.want {
			t.Fatalf("XP body %s: status = %d, want %d; response = %s", tc.body, rec.Code, tc.want, rec.Body.String())
		}
	}
}

func TestCriticalUserOperationsAreAtomicAndAudited(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from jobs.jobtrace_oauth_clients where client_id = 'force-logout-client-178'`)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, userOpsActorID, userOpsTargetID)
		_, _ = pool.Exec(ctx, `delete from learn.learner_profiles where user_id in ($1, $2)`, userOpsActorID, userOpsTargetID)
		_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id in ($1, $2)`, userOpsActorID, userOpsTargetID)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1, $2)`, userOpsActorID, userOpsTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, userOpsActorID, userOpsTargetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, userOpsActorID, userOpsTargetID)
	}
	cleanup()
	t.Cleanup(cleanup)

	_, err = pool.Exec(ctx, `
insert into identity.users
  (id, email, username, display_name, is_anonymous, account_status, session_token)
values
  ($1, 'ops-admin@example.com', 'ops_admin_178', 'Ops Admin', false, 'active', null),
  ($2, 'ops-target@example.com', 'ops_target_178', 'Ops Target', false, 'active', 'ops-target-session-178')`, userOpsActorID, userOpsTargetID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'admin')`, userOpsActorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into collab.collab_profiles (user_id, personal_room_code) values ($1, 'OPS178'), ($2, 'TGT178')`, userOpsActorID, userOpsTargetID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into billing.accounts (user_id, plan_id, subscription_status) values ($1, 'free', 'none'), ($2, 'free', 'none')`, userOpsActorID, userOpsTargetID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into learn.learner_profiles (user_id, xp) values ($1, 0), ($2, 10)`, userOpsActorID, userOpsTargetID); err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into identity.auth_identities
  (profile_id, provider, provider_subject, email, email_verified, claims)
values ($1, 'google', 'ops-target-google-178', 'ops-target@example.com', true, '{}'::jsonb)`, userOpsTargetID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into identity.password_reset_tokens (profile_id, token_hash, expires_at)
values ($1, 'ops-reset-token-178', now() + interval '1 hour')`, userOpsTargetID)
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
insert into identity.auth_siwe_challenges
  (profile_id, nonce_hash, session_binding_hash, domain, expires_at)
values
  ($1, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
   'example.com', now() + interval '1 hour')`, userOpsTargetID)
	if err != nil {
		t.Fatal(err)
	}

	mux := http.NewServeMux()
	handler := NewHandler(database.NewDB(pool), profile.NewRepository(database.NewDB(pool), nil), nil, nil, userOpsTestAuth{}, TestOwnership(database.NewDB(pool)))
	handler.Register(mux)
	request := func(path, body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Request-ID", "user-ops-178")
		mux.ServeHTTP(rec, req)
		return rec
	}

	// A connected app authorised from the account: one live token, one code
	// approved and not yet exchanged. Force logout must leave it nothing.
	if _, err := pool.Exec(ctx, `
insert into jobs.jobtrace_oauth_clients (client_id, client_name, redirect_uris)
values ('force-logout-client-178', 'Force logout test client', array['https://example.com/cb'])`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into jobs.jobtrace_oauth_codes
  (code_hash, client_id, profile_id, redirect_uri, code_challenge, scope, expires_at)
values ('force-logout-code-178', 'force-logout-client-178', $1, 'https://example.com/cb',
        'challenge', 'jobs:read', now() + interval '5 minutes')`, userOpsTargetID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into jobs.jobtrace_oauth_tokens
  (client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at)
values ('force-logout-client-178', $1, 'force-logout-access-178', 'force-logout-refresh-178',
        'jobs:read', now() + interval '1 hour', now() + interval '30 days')`, userOpsTargetID); err != nil {
		t.Fatal(err)
	}
	if rec := request("/api/admin/users/"+userOpsTargetID+"/force-logout", ""); rec.Code != http.StatusOK {
		t.Fatalf("force logout status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var liveTokens, pendingCodes int
	if err := pool.QueryRow(ctx, `
select
  (select count(*) from jobs.jobtrace_oauth_tokens where profile_id = $1 and revoked_at is null),
  (select count(*) from jobs.jobtrace_oauth_codes where profile_id = $1)`, userOpsTargetID).
		Scan(&liveTokens, &pendingCodes); err != nil {
		t.Fatal(err)
	}
	// The Jobs module owns the grants; a binary without it has no server to
	// redeem one, so force logout leaves them and reports none revoked.
	want := 0
	if _, jobs := jobcontract.RegisteredPrivacyPlan(); !jobs {
		want = 1
	}
	if liveTokens != want || pendingCodes != want {
		t.Fatalf("after force logout: %d live connected-app tokens, %d pending codes; want %d", liveTokens, pendingCodes, want)
	}
	if rec := request("/api/admin/users/"+userOpsTargetID+"/xp", `{"delta":25}`); rec.Code != http.StatusOK {
		t.Fatalf("XP status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := request("/api/admin/users/"+userOpsTargetID+"/xp", `{"delta":2147483647}`); rec.Code != http.StatusConflict {
		t.Fatalf("overflowing XP status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := request("/api/admin/users/"+userOpsTargetID+"/anonymize", ""); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("anonymize without billing status = %d, body = %s", rec.Code, rec.Body.String())
	}
	handler.closureBilling = &recordingClosureBilling{}
	grants := &storageGrantSpy{pool: pool, failProvider: "google_drive"}
	handler.erasure = spyingErasure{
		OperatorErasure: profile.NewOperatorErasure(profile.NewRepository(database.NewDB(pool), testPrivacyPlan(t)), nil),
		grants:          grants,
	}
	if rec := request("/api/admin/users/"+userOpsTargetID+"/anonymize", ""); rec.Code != http.StatusOK {
		t.Fatalf("anonymize status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if strings.Join(grants.revoked, ",") != "google_drive,dropbox" || grants.erasedAtCall {
		t.Fatalf("storage grants revoked = %v (erased before revocation: %v), want both OAuth grants before erasure",
			grants.revoked, grants.erasedAtCall)
	}

	var status string
	var anonymous, emailCleared, usernameCleared, legacyTokenCleared bool
	var epoch, xp int
	if err := pool.QueryRow(ctx, `
select u.account_status, u.is_anonymous, u.email is null, u.username is null,
       u.session_token is null, u.session_epoch, coalesce(lp.xp, 0)
from identity.users u
left join learn.learner_profiles lp on lp.user_id = u.id
where u.id = $1`, userOpsTargetID).Scan(
		&status, &anonymous, &emailCleared, &usernameCleared, &legacyTokenCleared, &epoch, &xp,
	); err != nil {
		t.Fatal(err)
	}
	if status != "suspended" || !anonymous || !emailCleared || !usernameCleared || !legacyTokenCleared || epoch != 2 || xp != 35 {
		t.Fatalf("profile after operations = status %q anonymous=%v emailCleared=%v usernameCleared=%v legacyTokenCleared=%v epoch=%d xp=%d",
			status, anonymous, emailCleared, usernameCleared, legacyTokenCleared, epoch, xp)
	}
	var identities, resetTokens, walletChallenges, auditRows int
	if err := pool.QueryRow(ctx, `select count(*) from identity.auth_identities where profile_id = $1`, userOpsTargetID).Scan(&identities); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from identity.password_reset_tokens where profile_id = $1`, userOpsTargetID).Scan(&resetTokens); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select count(*) from identity.auth_siwe_challenges where profile_id = $1`, userOpsTargetID).Scan(&walletChallenges); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and record_id = $2
  and action in ('force_logout', 'xp_adjust', 'anonymize')
  and before_json is not null and after_json is not null and metadata->>'request_id' = 'user-ops-178'`, userOpsActorID, userOpsTargetID).Scan(&auditRows); err != nil {
		t.Fatal(err)
	}
	if identities != 0 || resetTokens != 0 || walletChallenges != 0 || auditRows != 3 {
		t.Fatalf("cleanup/audit = identities %d resetTokens %d walletChallenges %d auditRows %d",
			identities, resetTokens, walletChallenges, auditRows)
	}
}

// testPrivacyPlan registers the plans this test verifies without importing
// internal/app/privacyplan (which imports admin).
func testPrivacyPlan(t *testing.T) *privacy.Registry {
	t.Helper()
	jobs, err := profile.JobsPrivacyPlan()
	if err != nil {
		t.Fatal(err)
	}
	registry := privacy.NewRegistry()
	for _, plan := range append([]privacy.Plan{auth.PrivacyPlan(), PrivacyPlan(), jobs, profile.PrivacyPlan()}, profile.ExtensionPrivacyPlans()...) {
		if err := registry.Register(plan); err != nil {
			t.Fatal(err)
		}
	}
	return registry
}
