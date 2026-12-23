package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5"
)

// The dangerous property of closure is ordering: billing must stop before the
// email that identifies the account is scrubbed, and nothing may be scrubbed if
// billing could not be stopped.

type closerSpy struct {
	anonCtxErr      error
	anonymized      []string
	audits          []string
	exportData      map[string]any
	exportErr       error
	anonErr         error
	anonMissing     bool
	legacyEraseErr  error
	legacyEraseArgs []string
}

func (c *closerSpy) AnonymizeProfile(ctx context.Context, id string) (bool, error) {
	c.anonCtxErr = ctx.Err()
	if c.anonErr != nil {
		return false, c.anonErr
	}
	if c.anonMissing {
		return false, nil
	}
	c.anonymized = append(c.anonymized, id)
	return true, nil
}

func (c *closerSpy) EraseJobsAccount(_ context.Context, id, verifiedEmail string) error {
	c.legacyEraseArgs = []string{id, verifiedEmail}
	return c.legacyEraseErr
}

func (c *closerSpy) ExportProfileData(context.Context, string) (map[string]any, error) {
	if c.exportErr != nil {
		return nil, c.exportErr
	}
	if c.exportData == nil {
		return map[string]any{}, nil
	}
	return c.exportData, nil
}

func (c *closerSpy) RecordClosureAudit(_ context.Context, _, summary string) error {
	c.audits = append(c.audits, summary)
	return nil
}

// The audit row is written after the erasure committed, and the erasure plan
// clears actor_email on this person's audit rows. Writing the address back in
// would keep the one direct identifier the request had just removed.
func TestClosureAuditKeepsNoErasedAddress(t *testing.T) {
	if !strings.Contains(closureAuditInsertSQL, "$1::uuid, $1::text, null, null, 'self', 'self'") {
		t.Fatalf("closure audit row stores an actor_email: %s", closureAuditInsertSQL)
	}
	// Nor the IP and user agent the plan blanks on crash reports.
	if !strings.Contains(closureAuditInsertSQL, "$3, null, null)") {
		t.Fatalf("closure audit row stores the IP or user agent: %s", closureAuditInsertSQL)
	}
	_, closer, _, mux := closureHandler(t, learner())
	if rec := closeRequest(mux, `{"confirm":"ada@example.com","reason":"moving on"}`); rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(closer.audits) != 1 || strings.Contains(closer.audits[0], "ada@example.com") {
		t.Fatalf("audits=%v", closer.audits)
	}
}

type cancellerSpy struct {
	onCancel func()
	called   []string
	canceled bool
	err      error
}

func (c *cancellerSpy) CancelForAccountClosure(_ context.Context, id string) (bool, error) {
	c.called = append(c.called, id)
	if c.onCancel != nil {
		c.onCancel()
	}
	return c.canceled, c.err
}

type closureAuth struct{ p *identitykit.Profile }

func (a closureAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.p == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return a.p, 0, ""
}

func closureHandler(t *testing.T, p *identitykit.Profile) (*Handler, *closerSpy, *cancellerSpy, *http.ServeMux) {
	t.Helper()
	h := NewHandler(nil, signedInJustNow(p))
	closer := &closerSpy{}
	canceller := &cancellerSpy{}
	WithAccountCloser(closer)(h)
	WithBillingCanceller(canceller)(h)
	mux := http.NewServeMux()
	h.registerAccountClosureRoutes(mux)
	return h, closer, canceller, mux
}

func closeRequest(mux *http.ServeMux, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/api/profiles/me/delete", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func learner() *identitykit.Profile {
	return &identitykit.Profile{ID: "p1", Email: "ada@example.com"}
}

func TestClosureRequiresTypingTheAccountEmail(t *testing.T) {
	_, closer, canceller, mux := closureHandler(t, learner())

	for _, body := range []string{`{}`, `{"confirm":""}`, `{"confirm":"someone@else.com"}`, `{"confirm":"DELETE"}`} {
		rec := closeRequest(mux, body)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("body %s: got %d, want 400", body, rec.Code)
		}
	}
	if len(closer.anonymized) != 0 || len(canceller.called) != 0 {
		t.Fatal("an unconfirmed request reached the destructive path")
	}
}

func TestClosureRefusesStaffSelfDeletion(t *testing.T) {
	for _, tc := range []struct {
		name    string
		role    string
		legacy  bool
		message string
	}{
		{name: "owner", role: identitykit.RoleOwner, message: "a full admin must be demoted"},
		{name: "admin", role: identitykit.RoleAdmin, message: "a full admin must be demoted"},
		{name: "support", role: identitykit.RoleSupport, message: "admin accounts are closed by another admin"},
		{name: "editor", role: identitykit.RoleEditor, message: "admin accounts are closed by another admin"},
		{name: "legacy admin", legacy: true, message: "a full admin must be demoted"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			staff := learner()
			staff.AdminRole = tc.role
			staff.IsAdmin = tc.legacy
			_, closer, canceller, mux := closureHandler(t, staff)
			rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
			if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), tc.message) {
				t.Fatalf("got %d: %s", rec.Code, rec.Body.String())
			}
			if len(closer.anonymized) != 0 || len(canceller.called) != 0 {
				t.Fatal("staff self deletion reached billing or erasure")
			}
		})
	}
}

func TestClosureAcceptsTheEmailCaseInsensitively(t *testing.T) {
	// Autocapitalise on mobile turns "ada@example.com" into "Ada@example.com";
	// refusing that would strand people on the one screen they cannot retry
	// from a different angle.
	_, closer, _, mux := closureHandler(t, learner())
	if rec := closeRequest(mux, `{"confirm":" Ada@Example.com "}`); rec.Code != http.StatusOK {
		t.Fatalf("got %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if len(closer.anonymized) != 1 {
		t.Fatal("a confirmed closure did not anonymize")
	}
}

func TestClosureCancelsBillingBeforeScrubbing(t *testing.T) {
	_, closer, canceller, mux := closureHandler(t, learner())
	canceller.canceled = true

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("got %d: %s", rec.Code, rec.Body.String())
	}
	if len(canceller.called) != 1 {
		t.Fatal("billing was not cancelled during closure")
	}
	if len(closer.anonymized) != 1 {
		t.Fatal("profile was not anonymized")
	}
	var body map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if body["subscription_ended"] != true {
		t.Fatalf("response did not report the cancellation: %v", body)
	}
}

func TestClosureAbortsWhenBillingCannotBeStopped(t *testing.T) {
	// The whole point of cancelling first: an erased account that Stripe keeps
	// charging produces a complaint nobody can answer, because the account it
	// refers to no longer has an email.
	_, closer, canceller, mux := closureHandler(t, learner())
	canceller.err = errors.New("stripe unreachable")

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("got %d, want 502", rec.Code)
	}
	if len(closer.anonymized) != 0 {
		t.Fatal("the profile was erased even though billing could not be stopped")
	}
	if !strings.Contains(rec.Body.String(), "nothing was deleted") {
		t.Fatalf("the error does not tell the customer their account survived: %s", rec.Body.String())
	}
}

func TestClosureStopsWhenArchivedJobsEraseFails(t *testing.T) {
	member := learner()
	member.EmailVerifiedAt = nil
	_, closer, _, mux := closureHandler(t, member)
	closer.legacyEraseErr = errors.New("archive unreachable")

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusBadGateway || len(closer.anonymized) != 0 {
		t.Fatalf("status=%d anonymized=%v, want abort before primary erasure", rec.Code, closer.anonymized)
	}
	if len(closer.legacyEraseArgs) != 2 || closer.legacyEraseArgs[0] != member.ID || closer.legacyEraseArgs[1] != "" {
		t.Fatalf("legacy erase arguments %v, want the profile ID and no unverified email", closer.legacyEraseArgs)
	}
}

func TestClosureRequiresBillingCanceller(t *testing.T) {
	h := NewHandler(nil, signedInJustNow(learner()))
	closer := &closerSpy{}
	WithAccountCloser(closer)(h)
	mux := http.NewServeMux()
	h.registerAccountClosureRoutes(mux)

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "nothing was deleted") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(closer.anonymized) != 0 {
		t.Fatal("account was erased without a billing canceller")
	}
}

func TestClosureReportsPossiblePartialWorkWhenErasureFails(t *testing.T) {
	_, closer, canceller, mux := closureHandler(t, learner())
	canceller.canceled = true
	closer.anonErr = errors.New("database unavailable")

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusInternalServerError || !strings.Contains(rec.Body.String(), "may have changed") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "nothing was deleted") || len(closer.audits) != 0 {
		t.Fatalf("failed closure reported a complete outcome: %s", rec.Body.String())
	}
}

// revocationAuth also implements the optional cache/session hooks, which the
// plain closureAuth deliberately does not — so the tests above still cover the
// degraded wiring where an authenticator offers neither.
type revocationAuth struct {
	p           *identitykit.Profile
	invalidated []string
	destroyed   int
	destroyErr  error
}

func (a *revocationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.p == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return a.p, 0, ""
}

func (a *revocationAuth) InvalidateAuthCache(pid string) {
	a.invalidated = append(a.invalidated, pid)
}

func (a *revocationAuth) DestroyCurrentSession(context.Context) error {
	a.destroyed++
	return a.destroyErr
}

func (a *revocationAuth) SessionSignedInAt(context.Context) (time.Time, bool) {
	return time.Now(), true
}

func revocationHandler(t *testing.T, auth *revocationAuth) (*closerSpy, *http.ServeMux) {
	t.Helper()
	h := NewHandler(nil, auth)
	closer := &closerSpy{}
	WithAccountCloser(closer)(h)
	WithBillingCanceller(&cancellerSpy{})(h)
	mux := http.NewServeMux()
	h.registerAccountClosureRoutes(mux)
	return closer, mux
}

func TestClosureRevokesTheCallersOwnAccess(t *testing.T) {
	// The transactional epoch bump alone is not revocation: ProfileFromRequest answers from a
	// 30s process cache, so a just-closed account kept authenticating for the
	// rest of that window and kept a usable cookie afterwards.
	auth := &revocationAuth{p: learner()}
	_, mux := revocationHandler(t, auth)

	if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusOK {
		t.Fatalf("got %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if len(auth.invalidated) != 1 || auth.invalidated[0] != "p1" {
		t.Fatalf("auth cache was not invalidated: %+v", auth.invalidated)
	}
	if auth.destroyed != 1 {
		t.Fatalf("the caller's own session was destroyed %d times, want 1", auth.destroyed)
	}
}

func TestClosureSucceedsWhenSessionTeardownFails(t *testing.T) {
	// Everything after the erasure is best-effort: the account is already gone,
	// and a 500 here would invite a retry that can no longer confirm the email.
	auth := &revocationAuth{p: learner(), destroyErr: errors.New("session store down")}
	closer, mux := revocationHandler(t, auth)

	if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusOK {
		t.Fatalf("got %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if len(closer.anonymized) != 1 {
		t.Fatal("the erasure was rolled back by a best-effort failure")
	}
}

func TestClosureIsAudited(t *testing.T) {
	_, closer, _, mux := closureHandler(t, learner())
	closeRequest(mux, `{"confirm":"ada@example.com","reason":"too expensive"}`)

	if len(closer.audits) != 1 {
		t.Fatal("closure left no audit entry")
	}
	if !strings.Contains(closer.audits[0], "too expensive") {
		t.Fatalf("the reason was dropped from the audit: %q", closer.audits[0])
	}
}

func TestClosureAndExportRequireSignIn(t *testing.T) {
	_, _, _, mux := closureHandler(t, nil)

	if rec := closeRequest(mux, `{"confirm":"x"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("close: got %d, want 401", rec.Code)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/profiles/me/export", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("export: got %d, want 401", rec.Code)
	}
}

func TestGuestsCannotCloseOrExport(t *testing.T) {
	guest := &identitykit.Profile{ID: "g1", IsAnonymous: true}
	_, _, _, mux := closureHandler(t, guest)
	if rec := closeRequest(mux, `{"confirm":"x"}`); rec.Code != http.StatusUnauthorized {
		t.Fatalf("got %d, want 401 for a guest", rec.Code)
	}
}

func TestExportIsNeverCached(t *testing.T) {
	// A per-identity document must not sit in a shared proxy or a shared
	// machine's browser cache.
	_, _, _, mux := closureHandler(t, learner())
	req := httptest.NewRequest(http.MethodGet, "/api/profiles/me/export", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("got %d, want 200", rec.Code)
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q, want no-store", got)
	}
	if !strings.Contains(rec.Body.String(), "exported_at") {
		t.Fatalf("export carries no timestamp: %s", rec.Body.String())
	}
	var data map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &data); err != nil {
		t.Fatal(err)
	}
	if data["profile_id"] != "p1" {
		t.Fatalf("export belongs to %v, want p1", data["profile_id"])
	}
}

// An export that cannot be completed must say so. The Jobs half lives in another
// service, so its outage is retryable and not an internal fault; anything else
// that goes wrong is still a 500.
func TestExportRefusesToHandOutAnIncompleteDocument(t *testing.T) {
	for name, tc := range map[string]struct {
		err        error
		wantStatus int
		retryAfter bool
	}{
		"jobs service unavailable": {fmt.Errorf("%w: %w", errJobsExportUnavailable, errors.New("jobs export: status 502")), http.StatusServiceUnavailable, true},
		"any other failure":        {errors.New("query failed"), http.StatusInternalServerError, false},
	} {
		t.Run(name, func(t *testing.T) {
			_, closer, _, mux := closureHandler(t, learner())
			closer.exportErr = tc.err
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/profiles/me/export", nil))
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After") != ""; got != tc.retryAfter {
				t.Errorf("Retry-After present = %v, want %v", got, tc.retryAfter)
			}
			if rec.Header().Get("Content-Disposition") != "" || strings.Contains(rec.Body.String(), "exported_at") {
				t.Errorf("a failed export was served as a download: %s", rec.Body.String())
			}
			if strings.Contains(rec.Body.String(), "status 502") {
				t.Errorf("the response leaks the upstream error: %s", rec.Body.String())
			}
		})
	}
}

// recentSignInAuth is closureAuth plus the session's sign-in time, as
// auth.Handler reports it.
type recentSignInAuth struct {
	closureAuth
	signedInAt time.Time
	known      bool
}

func (a recentSignInAuth) SessionSignedInAt(context.Context) (time.Time, bool) {
	return a.signedInAt, a.known
}

func signedInJustNow(p *identitykit.Profile) recentSignInAuth {
	return recentSignInAuth{closureAuth: closureAuth{p: p}, signedInAt: time.Now(), known: true}
}

func emaillessClosureHandler(t *testing.T, auth identitykit.Authenticator) (*closerSpy, *cancellerSpy, *http.ServeMux) {
	t.Helper()
	h := NewHandler(nil, auth)
	closer := &closerSpy{}
	canceller := &cancellerSpy{}
	WithAccountCloser(closer)(h)
	WithBillingCanceller(canceller)(h)
	mux := http.NewServeMux()
	h.registerAccountClosureRoutes(mux)
	return closer, canceller, mux
}

func TestClosureWithoutAnEmailNeverMatchesABlankConfirmation(t *testing.T) {
	// An empty confirm matching an empty email would delete on a blank string,
	// even right after a sign-in.
	phone := &identitykit.Profile{ID: "p1", Email: ""}
	closer, canceller, mux := emaillessClosureHandler(t, recentSignInAuth{
		closureAuth: closureAuth{p: phone}, signedInAt: time.Now(), known: true,
	})
	for _, body := range []string{`{"confirm":""}`, `{}`, `{"confirm":"delete"}`} {
		if rec := closeRequest(mux, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("body %s: got %d, want 400", body, rec.Code)
		}
	}
	if len(closer.anonymized) != 0 || len(canceller.called) != 0 {
		t.Fatal("an account with no email was erased without the phrase")
	}
}

func TestClosureWithoutAnEmailRequiresARecentSignIn(t *testing.T) {
	phone := &identitykit.Profile{ID: "p1", Email: ""}
	for _, tc := range []struct {
		name string
		auth identitykit.Authenticator
	}{
		{name: "no sign-in time (older session)", auth: recentSignInAuth{closureAuth: closureAuth{p: phone}}},
		{name: "signed in an hour ago", auth: recentSignInAuth{
			closureAuth: closureAuth{p: phone}, signedInAt: time.Now().Add(-time.Hour), known: true,
		}},
		{name: "authenticator cannot tell", auth: closureAuth{p: phone}},
	} {
		closer, canceller, mux := emaillessClosureHandler(t, tc.auth)
		rec := closeRequest(mux, `{"confirm":"close my account"}`)
		if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "sign in again") {
			t.Fatalf("%s: got %d %s, want 403 asking to sign in again", tc.name, rec.Code, rec.Body.String())
		}
		if len(closer.anonymized) != 0 || len(canceller.called) != 0 {
			t.Fatalf("%s: a stale session reached the destructive path", tc.name)
		}
	}
}

// The email is shown by /api/auth/me to whoever holds the session, so typing it
// back is no proof of the owner: a session left open or stolen erased the
// account with one request. Email accounts sign in again like everyone else.
func TestEmailAccountsRequireARecentSignIn(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth identitykit.Authenticator
	}{
		{name: "no sign-in time (older session)", auth: recentSignInAuth{closureAuth: closureAuth{p: learner()}}},
		{name: "signed in an hour ago", auth: recentSignInAuth{
			closureAuth: closureAuth{p: learner()}, signedInAt: time.Now().Add(-time.Hour), known: true,
		}},
		{name: "authenticator cannot tell", auth: closureAuth{p: learner()}},
	} {
		closer, canceller, mux := emaillessClosureHandler(t, tc.auth)
		rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
		if rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "sign in again") {
			t.Fatalf("%s: got %d %s, want 403 asking to sign in again", tc.name, rec.Code, rec.Body.String())
		}
		if len(closer.anonymized) != 0 || len(canceller.called) != 0 {
			t.Fatalf("%s: a stale session reached the destructive path", tc.name)
		}
	}
}

func TestPhoneAndWalletAccountsCloseAfterSigningInAgain(t *testing.T) {
	// Phone-only and wallet-only accounts have no email. They used to be told to
	// contact support; a fresh phone code or wallet signature is the
	// re-confirmation now, and the same erasure pipeline runs.
	for _, p := range []*identitykit.Profile{
		{ID: "phone-1", DisplayName: "Member 4567"},
		{ID: "wallet-1", DisplayName: "0xabc…def"},
	} {
		closer, canceller, mux := emaillessClosureHandler(t, recentSignInAuth{
			closureAuth: closureAuth{p: p}, signedInAt: time.Now().Add(-2 * time.Minute), known: true,
		})
		rec := closeRequest(mux, `{"confirm":"  Close My  Account ","reason":"done"}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: got %d %s, want 200", p.ID, rec.Code, rec.Body.String())
		}
		if len(canceller.called) != 1 || len(closer.anonymized) != 1 || closer.anonymized[0] != p.ID {
			t.Fatalf("%s: billing=%v anonymized=%v", p.ID, canceller.called, closer.anonymized)
		}
		if len(closer.audits) != 1 {
			t.Fatalf("%s: audits=%v", p.ID, closer.audits)
		}
	}
}

func TestEmailAccountsStillTypeTheirEmail(t *testing.T) {
	// The phrase is only for accounts without an email: an email account that
	// signed in a moment ago still has to type its address.
	closer, _, mux := emaillessClosureHandler(t, recentSignInAuth{
		closureAuth: closureAuth{p: learner()}, signedInAt: time.Now(), known: true,
	})
	if rec := closeRequest(mux, `{"confirm":"close my account"}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400", rec.Code)
	}
	if len(closer.anonymized) != 0 {
		t.Fatal("an email account closed on the phrase")
	}
}

// The closure tests above register the routes directly, which proves the
// handlers behave but NOT that anyone mounts them. Deleting the
// registerAccountClosureRoutes call from Register would leave every test above
// green while both endpoints 404 in production, so assert the public path.
func TestClosureRoutesAreMountedByRegister(t *testing.T) {
	h := NewHandler(nil, closureAuth{p: learner()})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, "/api/profiles/me/delete"},
		{http.MethodGet, "/api/profiles/me/export"},
	} {
		req := httptest.NewRequest(tc.method, "http://local.invalid"+tc.path, nil)
		_, pattern := mux.Handler(req)
		if pattern != tc.method+" "+tc.path {
			t.Fatalf("%s %s is not mounted by Register (matched %q)", tc.method, tc.path, pattern)
		}
	}
}

// The Jobs archive can match an unknown profile ID by email. Only a verified
// address may identify the archived account to erase.
func TestClosureSendsJobsOnlyAVerifiedEmail(t *testing.T) {
	for _, tc := range []struct {
		name      string
		verified  bool
		wantEmail string
	}{
		{name: "unverified", verified: false, wantEmail: ""},
		{name: "verified", verified: true, wantEmail: "ada@example.com"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := learner()
			if tc.verified {
				at := time.Now()
				p.EmailVerifiedAt = &at
			}
			_, closer, _, mux := closureHandler(t, p)
			if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusOK {
				t.Fatalf("got %d: %s", rec.Code, rec.Body.String())
			}
			got := closer.legacyEraseArgs
			if len(got) != 2 || got[0] != p.ID || got[1] != tc.wantEmail {
				t.Fatalf("erase arguments = %q, want profile %q and email %q", got, p.ID, tc.wantEmail)
			}
		})
	}
}

// Gift invitations that never became a grant on this account carry only the
// address, so the profile-id plan cannot reach them. The step that clears them
// matches on the profile's verified address and must run with that id.
type verifiedEmailStubRow struct {
	email string
	err   error
}

func (r verifiedEmailStubRow) Scan(dest ...any) error {
	if r.err != nil {
		return r.err
	}
	*dest[0].(*string) = r.email
	return nil
}

type verifiedEmailQuerier struct {
	*erasureRecorder
	row verifiedEmailStubRow
}

func (q *verifiedEmailQuerier) QueryRow(context.Context, string, ...any) pgx.Row {
	return q.row
}

func TestErasureRunsPreScrubEmailHooksOnlyForVerifiedEmail(t *testing.T) {
	var seen []string
	repo := &Repository{
		preScrubEmailHooks: []PreScrubEmailHook{
			func(_ context.Context, _ Execer, email string) error {
				seen = append(seen, email)
				return nil
			},
		},
	}
	// Verified email triggers hook.
	if err := repo.erasePreScrubByEmail(context.Background(), &verifiedEmailQuerier{
		erasureRecorder: &erasureRecorder{},
		row:             verifiedEmailStubRow{email: "ada@example.com"},
	}, "p1"); err != nil {
		t.Fatal(err)
	}
	if len(seen) != 1 || seen[0] != "ada@example.com" {
		t.Fatalf("seen = %v, want [ada@example.com]", seen)
	}
	// No verified email skips hooks.
	seen = nil
	if err := repo.erasePreScrubByEmail(context.Background(), &verifiedEmailQuerier{
		erasureRecorder: &erasureRecorder{},
		row:             verifiedEmailStubRow{err: pgx.ErrNoRows},
	}, "p2"); err != nil {
		t.Fatal(err)
	}
	if len(seen) != 0 {
		t.Fatalf("seen = %v, want empty when no verified email", seen)
	}
	// Hook failure aborts erasure.
	repo.preScrubEmailHooks = []PreScrubEmailHook{
		func(context.Context, Execer, string) error { return errors.New("boom") },
	}
	if err := repo.erasePreScrubByEmail(context.Background(), &verifiedEmailQuerier{
		erasureRecorder: &erasureRecorder{},
		row:             verifiedEmailStubRow{email: "ada@example.com"},
	}, "p3"); err == nil {
		t.Fatal("a failed pre-scrub hook must abort the erasure transaction")
	}
}

type storageGrantStore struct {
	*integrationStore
	storage  []StorageIntegrationStatus
	revoked  []string
	failWith error
	closer   *closerSpy
}

func (s *storageGrantStore) ListStorageIntegrations(context.Context, string) ([]StorageIntegrationStatus, error) {
	return s.storage, nil
}

func (s *storageGrantStore) DeleteStorageIntegrationSecure(_ context.Context, _ string, provider string) error {
	if len(s.closer.anonymized) > 0 {
		return errors.New("revoked after erasure deleted the row")
	}
	s.revoked = append(s.revoked, provider)
	return s.failWith
}

// Erasure deletes the stored refresh tokens. Without revoking them first the
// grant stayed live on the person's Drive or Dropbox account.
func TestClosureRevokesStorageGrantsBeforeErasure(t *testing.T) {
	for _, failWith := range []error{nil, errors.New("provider down")} {
		closer := &closerSpy{}
		store := &storageGrantStore{
			integrationStore: &integrationStore{credentials: map[string]aikit.AIProviderCredential{}},
			storage: []StorageIntegrationStatus{
				{Provider: "google_drive", AuthKind: "oauth"},
				{Provider: "s3", AuthKind: "s3"},
				{Provider: "dropbox", AuthKind: "oauth"},
			},
			failWith: failWith,
			closer:   closer,
		}
		h := NewHandler(store, signedInJustNow(learner()))
		WithAccountCloser(closer)(h)
		WithBillingCanceller(&cancellerSpy{})(h)
		mux := http.NewServeMux()
		h.registerAccountClosureRoutes(mux)

		if rec := closeRequest(mux, `{"confirm":"ada@example.com"}`); rec.Code != http.StatusOK {
			t.Fatalf("failWith=%v: got %d: %s", failWith, rec.Code, rec.Body.String())
		}
		if strings.Join(store.revoked, ",") != "google_drive,dropbox" {
			t.Fatalf("failWith=%v: revoked %v, want the two OAuth grants", failWith, store.revoked)
		}
		if len(closer.anonymized) != 1 {
			t.Fatalf("failWith=%v: a revocation failure must not stop the erasure", failWith)
		}
	}
}

// A tab closed after Stripe confirmed the cancellation cancelled the request
// context, so the erasure failed: billing gone, account and data kept.
func TestClosureFinishesErasureAfterTheClientLeaves(t *testing.T) {
	_, closer, canceller, mux := closureHandler(t, learner())
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	canceller.canceled = true
	canceller.onCancel = cancel
	req := httptest.NewRequest(http.MethodPost, "/api/profiles/me/delete",
		strings.NewReader(`{"confirm":"ada@example.com"}`)).WithContext(ctx)
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(httptest.NewRecorder(), req)
	if len(closer.anonymized) != 1 || closer.anonCtxErr != nil {
		t.Fatalf("anonymized=%v ctxErr=%v; erasure must outlive the client", closer.anonymized, closer.anonCtxErr)
	}
	if len(closer.audits) != 1 {
		t.Fatalf("audits=%v", closer.audits)
	}
}

type readinessAwareCloser struct {
	*closerSpy
	readyErr error
}

func (c *readinessAwareCloser) ErasureReady(context.Context) error {
	return c.readyErr
}

func TestClosureChecksErasureReadyBeforeCancellingBilling(t *testing.T) {
	base := &closerSpy{}
	closer := &readinessAwareCloser{closerSpy: base, readyErr: errors.New("missing RLS_BYPASS_DATABASE_URL")}
	canceller := &cancellerSpy{}
	h := NewHandler(nil, signedInJustNow(learner()))
	WithAccountCloser(closer)(h)
	WithBillingCanceller(canceller)(h)
	mux := http.NewServeMux()
	h.registerAccountClosureRoutes(mux)

	rec := closeRequest(mux, `{"confirm":"ada@example.com"}`)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503 when ErasureReady fails (%s)", rec.Code, rec.Body.String())
	}
	if len(canceller.called) != 0 {
		t.Fatalf("billing cancel was called (%v) despite ErasureReady failing", canceller.called)
	}
	if len(base.anonymized) != 0 {
		t.Fatalf("anonymize was called (%v) despite ErasureReady failing", base.anonymized)
	}
}

func TestExportSupportTicketsSQLExcludesInternalVoidedAndArchivedComments(t *testing.T) {
	flat := strings.Join(strings.Fields(strings.ToLower(exportSupportTicketsSQL)), " ")
	for _, want := range []string{
		"not coalesce(x.internal, false)",
		"not coalesce(x.voided, false)",
		"not coalesce(x.archived, false)",
	} {
		if !strings.Contains(flat, want) {
			t.Fatalf("exportSupportTicketsSQL missing %q:\n%s", want, exportSupportTicketsSQL)
		}
	}
}
