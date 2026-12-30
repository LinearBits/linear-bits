package auth

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func closeTestSessionManager(sm *scs.SessionManager, db *sql.DB) {
	if sm != nil {
		if store, ok := sm.Store.(*ctxSessionStore); ok {
			store.Close()
		}
	}
	if db != nil {
		_ = db.Close()
	}
}

func TestCtxSessionStoreCloseStopsCleanup(t *testing.T) {
	store := newCtxSessionStore(nil)
	done := make(chan struct{})
	go func() {
		store.Close()
		store.Close()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("session cleanup did not stop")
	}
}

// hangingExecConnector opens connections whose Exec blocks until its context
// ends, like a cleanup DELETE stuck behind a slow database.
type hangingExecConnector struct{ started chan struct{} }

func (c hangingExecConnector) Connect(context.Context) (driver.Conn, error) {
	return hangingExecConn(c), nil
}

func (c hangingExecConnector) Driver() driver.Driver { return nil }

type hangingExecConn struct{ started chan struct{} }

func (hangingExecConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("unsupported") }
func (hangingExecConn) Close() error                        { return nil }
func (hangingExecConn) Begin() (driver.Tx, error)           { return nil, errors.New("unsupported") }

func (c hangingExecConn) ExecContext(ctx context.Context, _ string, _ []driver.NamedValue) (driver.Result, error) {
	c.started <- struct{}{}
	<-ctx.Done()
	return nil, ctx.Err()
}

// Close runs on every deploy after the HTTP drain. A cleanup in flight used
// to hold it for the whole sessionStoreTimeout; Close now cancels it.
func TestCtxSessionStoreCloseCancelsARunningCleanup(t *testing.T) {
	started := make(chan struct{}, 1)
	db := sql.OpenDB(hangingExecConnector{started: started})
	defer db.Close()
	store := &ctxSessionStore{db: db, stopped: make(chan struct{})}
	store.done, store.stop = context.WithCancel(context.Background())
	go store.runCleanup(time.Millisecond)
	<-started

	begin := time.Now()
	store.Close()
	if waited := time.Since(begin); waited > time.Second {
		t.Fatalf("Close waited %s for the running cleanup", waited)
	}
}

type recordingExecConnector struct{ queryCh chan string }

func (c recordingExecConnector) Connect(context.Context) (driver.Conn, error) {
	return recordingExecConn(c), nil
}

func (c recordingExecConnector) Driver() driver.Driver { return nil }

type recordingExecConn struct{ queryCh chan string }

func (recordingExecConn) Prepare(string) (driver.Stmt, error) { return nil, errors.New("unsupported") }
func (recordingExecConn) Close() error                        { return nil }
func (recordingExecConn) Begin() (driver.Tx, error)           { return nil, errors.New("unsupported") }

func (c recordingExecConn) ExecContext(_ context.Context, query string, _ []driver.NamedValue) (driver.Result, error) {
	select {
	case c.queryCh <- query:
	default:
	}
	return driver.RowsAffected(0), nil
}

// Regression test (F008): expired session cleanup must delete in bounded
// batches (LIMIT 5000) rather than locking every expired row in one sweep.
func TestCtxSessionStoreCleanupUsesBoundedBatches(t *testing.T) {
	queryCh := make(chan string, 1)
	db := sql.OpenDB(recordingExecConnector{queryCh: queryCh})
	defer db.Close()
	store := &ctxSessionStore{db: db, stopped: make(chan struct{})}
	store.done, store.stop = context.WithCancel(context.Background())
	go store.runCleanup(time.Millisecond)
	defer store.Close()

	select {
	case query := <-queryCh:
		lower := strings.ToLower(query)
		if !strings.Contains(lower, "limit 5000") || !strings.Contains(lower, "where token in") {
			t.Fatalf("cleanup SQL is not a bounded 5000-row batch delete: %s", query)
		}
	case <-time.After(time.Second):
		t.Fatal("cleanup did not execute")
	}
}

type commitFailureStore struct{}

func (commitFailureStore) Delete(string) error { return nil }

func (commitFailureStore) Find(string) ([]byte, bool, error) { return nil, false, nil }

func (commitFailureStore) Commit(string, []byte, time.Time) error {
	return errors.New("session store unavailable")
}

func TestSessionMiddlewareFailsClosedWhenSessionCommitFails(t *testing.T) {
	sm := scs.New()
	sm.Store = commitFailureStore{}
	handler := (&Handler{sessions: sm}).SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sm.Put(r.Context(), sessionProfileKey, "profile-id")
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/api/auth/login", nil))

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", recorder.Code, http.StatusInternalServerError)
	}
	if body := recorder.Body.String(); !strings.Contains(body, "session error") || strings.Contains(body, `"ok"`) {
		t.Fatalf("unexpected response body: %s", body)
	}
	if cookie := recorder.Header().Get("Set-Cookie"); cookie != "" {
		t.Fatalf("Set-Cookie = %q, want empty", cookie)
	}
}

type statefulSessionStore struct {
	data       map[string][]byte
	failDelete bool
}

func (s *statefulSessionStore) Delete(token string) error {
	if s.failDelete {
		return errors.New("session store unavailable")
	}
	delete(s.data, token)
	return nil
}

func (s *statefulSessionStore) Find(token string) ([]byte, bool, error) {
	b, ok := s.data[token]
	return b, ok, nil
}

func (s *statefulSessionStore) Commit(token string, b []byte, _ time.Time) error {
	s.data[token] = append([]byte(nil), b...)
	return nil
}

func TestLogoutFailsWhenServerCannotDestroySession(t *testing.T) {
	store := &statefulSessionStore{data: make(map[string][]byte)}
	sm := scs.New()
	sm.Store = store
	sm.Cookie.Name = "linear_pad_session"

	ctx, err := sm.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	sm.Put(ctx, sessionProfileKey, "profile-id")
	token, _, err := sm.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	store.failDelete = true

	handler := &Handler{sessions: sm}
	mux := http.NewServeMux()
	handler.Register(mux)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	request.AddCookie(&http.Cookie{Name: sm.Cookie.Name, Value: token})
	response := httptest.NewRecorder()
	handler.SessionMiddleware(mux).ServeHTTP(response, request)

	if response.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusInternalServerError)
	}
	if body := response.Body.String(); !strings.Contains(body, "could not sign out") {
		t.Fatalf("unexpected response body: %s", body)
	}
	if cookie := response.Header().Get("Set-Cookie"); cookie != "" {
		t.Fatalf("Set-Cookie = %q, want empty when session deletion fails", cookie)
	}
}

type epochFailureStore struct{ *mockAuthStore }

func (*epochFailureStore) SessionEpoch(context.Context, string) (int, error) {
	return 0, errors.New("session epoch unavailable")
}

func TestMeReportsSessionEpochOutageWithoutSigningOut(t *testing.T) {
	base := newMockAuthStore()
	base.byID["profile-id"] = &identitykit.Profile{ID: "profile-id", DisplayName: "Ada"}
	sm := scs.New()
	handler := &Handler{profiles: &epochFailureStore{mockAuthStore: base}, sessions: sm}
	ctx, err := sm.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	sm.Put(ctx, sessionProfileKey, "profile-id")
	sm.Put(ctx, sessionEpochKey, 1)
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil).WithContext(ctx)
	response := httptest.NewRecorder()

	handler.handleMe(response, request)

	if response.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusInternalServerError)
	}
	if body := response.Body.String(); !strings.Contains(body, "database error") {
		t.Fatalf("unexpected response body: %s", body)
	}
}

func TestMeRejectsSuspendedAccount(t *testing.T) {
	store := newMockAuthStore()
	store.byID["profile-id"] = &identitykit.Profile{ID: "profile-id", AccountStatus: "suspended"}
	sm := scs.New()
	handler := &Handler{profiles: store, sessions: sm}
	ctx, err := sm.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	sm.Put(ctx, sessionProfileKey, "profile-id")
	sm.Put(ctx, sessionEpochKey, 1)
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil).WithContext(ctx)
	response := httptest.NewRecorder()

	handler.handleMe(response, request)

	if response.Code != http.StatusForbidden || !strings.Contains(response.Body.String(), "account suspended") {
		t.Fatalf("status = %d, body = %s", response.Code, response.Body.String())
	}
	if p, status, reason := handler.ProfileFromRequest(ctx, request); p != nil || status != http.StatusForbidden || reason != "account suspended" {
		t.Fatalf("protected profile = %+v, status = %d, reason = %q", p, status, reason)
	}
}

// A session left on another device after its owner closed the account reads as
// signed out, so the browser can start over as a guest instead of being told
// the account is suspended on every request.
func TestErasedAccountSessionReadsAsSignedOut(t *testing.T) {
	store := newMockAuthStore()
	store.byID["profile-id"] = &identitykit.Profile{ID: "profile-id", IsAnonymous: true, AccountStatus: "suspended"}
	sm := scs.New()
	handler := &Handler{profiles: store, sessions: sm}
	ctx, err := sm.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	sm.Put(ctx, sessionProfileKey, "profile-id")
	sm.Put(ctx, sessionEpochKey, 0)
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil).WithContext(ctx)
	response := httptest.NewRecorder()

	handler.handleMe(response, request)

	if response.Code != http.StatusNoContent {
		t.Fatalf("status = %d, body = %s", response.Code, response.Body.String())
	}
	if p, status, _ := handler.ProfileFromRequest(ctx, request); p != nil || status != http.StatusUnauthorized {
		t.Fatalf("protected profile = %+v, status = %d", p, status)
	}
}

func TestCrossSiteCookiesEnabled(t *testing.T) {
	tests := []struct {
		name     string
		env      map[string]string
		expected bool
	}{
		{
			name: "local dev defaults",
			env: map[string]string{
				"ALLOWED_ORIGINS":   "",
				"COOKIE_CROSS_SITE": "",
			},
			expected: false,
		},
		{
			// Allowlist alone is same-site production (api.linearbits.com SSO).
			name: "production allowlist without cross-site flag",
			env: map[string]string{
				"ALLOWED_ORIGINS":   "https://linearpad.linearbits.com",
				"COOKIE_CROSS_SITE": "",
			},
			expected: false,
		},
		{
			// Security: SameSite=None is unsafe when the CORS allowlist is empty
			// (setCORS would reflect any origin with credentials), so the override
			// is ignored without ALLOWED_ORIGINS.
			name: "cross-site override ignored without allowlist",
			env: map[string]string{
				"ALLOWED_ORIGINS":   "",
				"COOKIE_CROSS_SITE": "true",
			},
			expected: false,
		},
		{
			name: "cross-site override honored with allowlist",
			env: map[string]string{
				"ALLOWED_ORIGINS":   "https://admin.example.com",
				"COOKIE_CROSS_SITE": "true",
			},
			expected: true,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for k, v := range tt.env {
				t.Setenv(k, v)
			}
			if got := crossSiteCookiesEnabled(config.LoadOrigins()); got != tt.expected {
				t.Fatalf("crossSiteCookiesEnabled(config.LoadOrigins()) = %v, want %v", got, tt.expected)
			}
		})
	}
}

func TestSessionCookieFlagsCrossSite(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "https://algomove.up.railway.app")
	t.Setenv("COOKIE_CROSS_SITE", "true")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if sm.Cookie.SameSite != http.SameSiteNoneMode {
		t.Fatalf("SameSite = %v, want None", sm.Cookie.SameSite)
	}
	if !sm.Cookie.Secure {
		t.Fatal("Secure = false, want true")
	}
	if !sm.Cookie.Partitioned {
		t.Fatal("Partitioned = false, want true")
	}
}

func TestSessionCookieFlagsSameSiteProd(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "https://linearpad.linearbits.com,https://linearjob.linearbits.com")
	t.Setenv("COOKIE_CROSS_SITE", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if sm.Cookie.SameSite != http.SameSiteLaxMode {
		t.Fatalf("SameSite = %v, want Lax", sm.Cookie.SameSite)
	}
	if !sm.Cookie.Secure {
		t.Fatal("Secure = false, want true")
	}
	if sm.Cookie.Partitioned {
		t.Fatal("Partitioned = true, want false")
	}
}

func TestSessionCookieFlagsLocalDev(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "")
	t.Setenv("COOKIE_CROSS_SITE", "")
	t.Setenv("API_PUBLIC_URL", "")
	t.Setenv("APP_URL", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if sm.Cookie.SameSite != http.SameSiteLaxMode {
		t.Fatalf("SameSite = %v, want Lax", sm.Cookie.SameSite)
	}
	if sm.Cookie.Secure {
		t.Fatal("Secure = true, want false")
	}
	if sm.Cookie.Partitioned {
		t.Fatal("Partitioned = true, want false")
	}
}

func TestSessionCookieSecureForHTTPSPublicURLWithoutAllowlist(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "")
	t.Setenv("COOKIE_CROSS_SITE", "")
	t.Setenv("API_PUBLIC_URL", "https://api.example.com")
	t.Setenv("APP_URL", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if !sm.Cookie.Secure {
		t.Fatal("Secure = false for an HTTPS public API URL")
	}
}

func TestSessionCookieFlagsLocalDevWithAllowlist(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "http://localhost:4321,http://127.0.0.1:4329")
	t.Setenv("COOKIE_CROSS_SITE", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if sm.Cookie.SameSite != http.SameSiteLaxMode {
		t.Fatalf("SameSite = %v, want Lax", sm.Cookie.SameSite)
	}
	if sm.Cookie.Secure {
		t.Fatal("Secure = true, want false for loopback HTTP origins")
	}
	if sm.Cookie.Partitioned {
		t.Fatal("Partitioned = true, want false")
	}
}

// Phone-on-the-LAN testing adds a private-IP origin. It is still plain HTTP, so
// a Secure cookie would be dropped by every browser on that device.
func TestSessionCookieFlagsLocalDevWithLANOrigin(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "http://localhost:4321,http://127.0.0.1:4329,http://192.168.1.20:4321,http://dev-laptop.local:4321")
	t.Setenv("COOKIE_CROSS_SITE", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if sm.Cookie.Secure {
		t.Fatal("Secure = true, want false for plain-HTTP LAN dev origins")
	}
}

func TestSessionCookieSecureWhenAllowlistMixesLANAndHTTPS(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "http://192.168.1.20:4321,https://linearpad.linearbits.com")
	t.Setenv("COOKIE_CROSS_SITE", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if !sm.Cookie.Secure {
		t.Fatal("Secure = false, want true when the allowlist has an HTTPS origin")
	}
}

func TestSessionCookieSecureInProductionRegardlessOfOrigins(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("ALLOWED_ORIGINS", "http://localhost:4321")
	t.Setenv("COOKIE_CROSS_SITE", "")
	t.Setenv("API_PUBLIC_URL", "")
	t.Setenv("APP_URL", "")

	if !sessionCookieSecure(config.LoadOrigins()) {
		t.Fatal("production must set Secure even when the allowlist looks local")
	}
}

func TestSessionCookieSecureForPublicHTTPOrigin(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "http://linearpad.linearbits.com")
	t.Setenv("COOKIE_CROSS_SITE", "")

	sm, db, err := newSessionManager("postgres://unused", config.LoadOrigins())
	if err != nil {
		t.Fatalf("newSessionManager: %v", err)
	}
	defer closeTestSessionManager(sm, db)

	if !sm.Cookie.Secure {
		t.Fatal("Secure = false, want true for a routable public host")
	}
}
