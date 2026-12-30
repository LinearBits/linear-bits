package auth

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"
	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type mockAuthStore struct {
	byEmail     map[string]*identitykit.Profile
	hashes      map[string]string
	byID        map[string]*identitykit.Profile
	epochs      map[string]int
	tokens      map[string]*PasswordResetToken
	updatedHash map[string]string
	inserts     int
	adminSet    []string
}

func newMockAuthStore() *mockAuthStore {
	return &mockAuthStore{
		byEmail:     map[string]*identitykit.Profile{},
		hashes:      map[string]string{},
		byID:        map[string]*identitykit.Profile{},
		epochs:      map[string]int{},
		tokens:      map[string]*PasswordResetToken{},
		updatedHash: map[string]string{},
	}
}

func (m *mockAuthStore) PromoteAdmin(_ context.Context, email string) (bool, error) {
	m.adminSet = append(m.adminSet, email)
	return true, nil
}
func (m *mockAuthStore) ProfileByID(_ context.Context, id string) (*identitykit.Profile, error) {
	return m.byID[id], nil
}
func (m *mockAuthStore) SessionEpoch(_ context.Context, id string) (int, error) {
	if ep, ok := m.epochs[id]; ok {
		return ep, nil
	}
	return 1, nil
}
func (m *mockAuthStore) CreateEmailUser(context.Context, string, string, string) (*identitykit.GuestSession, error) {
	return nil, nil
}
func (m *mockAuthStore) CreatePasswordUser(context.Context, string, string, string, string) (*identitykit.GuestSession, error) {
	return nil, nil
}
func (m *mockAuthStore) UpgradeGuestToPasswordUser(context.Context, string, string, string, string, string) (*identitykit.GuestSession, error) {
	return nil, identitykit.ErrGuestNotUpgradable
}
func (m *mockAuthStore) ProfileByEmail(_ context.Context, email string) (*identitykit.Profile, string, error) {
	p := m.byEmail[email]
	if p == nil {
		return nil, "", nil
	}
	return p, m.hashes[email], nil
}
func (m *mockAuthStore) ProfileByIdentifier(ctx context.Context, identifier string) (*identitykit.Profile, string, error) {
	return m.ProfileByEmail(ctx, identifier)
}
func (m *mockAuthStore) CreateGuest(context.Context) (*identitykit.GuestSession, error) {
	return nil, nil
}
func (m *mockAuthStore) UpdatePasswordHashByID(_ context.Context, profileID, passwordHash string) error {
	m.updatedHash[profileID] = passwordHash
	return nil
}
func (m *mockAuthStore) InvalidatePasswordResetTokens(_ context.Context, profileID string) error {
	for _, tok := range m.tokens {
		if tok.ProfileID == profileID && tok.UsedAt == nil {
			now := time.Now().UTC()
			tok.UsedAt = &now
		}
	}
	return nil
}
func (m *mockAuthStore) InsertPasswordResetToken(_ context.Context, profileID, tokenHash, _ string, expiresAt time.Time) (*PasswordResetToken, error) {
	m.inserts++
	tok := &PasswordResetToken{
		ID:        "tok-" + tokenHash[:8],
		ProfileID: profileID,
		TokenHash: tokenHash,
		ExpiresAt: expiresAt,
	}
	m.tokens[tokenHash] = tok
	return tok, nil
}
func (m *mockAuthStore) ReplacePasswordResetToken(ctx context.Context, profileID, tokenHash, userAgent string, expiresAt time.Time) (*PasswordResetToken, error) {
	if err := m.InvalidatePasswordResetTokens(ctx, profileID); err != nil {
		return nil, err
	}
	return m.InsertPasswordResetToken(ctx, profileID, tokenHash, userAgent, expiresAt)
}
func (m *mockAuthStore) PasswordResetTokenByHash(_ context.Context, tokenHash string) (*PasswordResetToken, error) {
	return m.tokens[tokenHash], nil
}
func (m *mockAuthStore) MarkPasswordResetTokenUsed(_ context.Context, id string) (bool, error) {
	for _, tok := range m.tokens {
		if tok.ID == id && tok.UsedAt == nil {
			now := time.Now().UTC()
			tok.UsedAt = &now
			return true, nil
		}
	}
	return false, nil
}

func (m *mockAuthStore) ConsumePasswordReset(_ context.Context, tokenHash, passwordHash string) (string, error) {
	tok := m.tokens[tokenHash]
	if tok == nil || tok.UsedAt != nil || time.Now().UTC().After(tok.ExpiresAt.UTC()) {
		return "", nil
	}
	now := time.Now().UTC()
	for _, candidate := range m.tokens {
		if candidate.ProfileID == tok.ProfileID && candidate.UsedAt == nil {
			candidate.UsedAt = &now
		}
	}
	m.updatedHash[tok.ProfileID] = passwordHash
	return tok.ProfileID, nil
}

func TestHandleForgotPasswordOpaque(t *testing.T) {
	store := newMockAuthStore()
	h := &Handler{profiles: store}
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/auth/forgot-password", strings.NewReader(`{"email":"nobody@example.com"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	var body map[string]any
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body["ok"] != true {
		t.Fatalf("expected ok=true, got %#v", body)
	}
	if store.inserts != 0 {
		t.Fatalf("expected no token insert for unknown email")
	}
}

func TestHandleResetPasswordInvalidToken(t *testing.T) {
	store := newMockAuthStore()
	h := &Handler{profiles: store}
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodPost, "/api/auth/reset-password", strings.NewReader(`{"token":"bad","password":"newpassword1"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestHandleResetPasswordExpiredToken(t *testing.T) {
	store := newMockAuthStore()
	p := &identitykit.Profile{ID: "p1", Email: "you@example.com", DisplayName: "You"}
	store.byID["p1"] = p
	raw := "raw-reset-token-value"
	hash := hashPasswordResetToken(raw)
	store.tokens[hash] = &PasswordResetToken{
		ID:        "tok1",
		ProfileID: "p1",
		TokenHash: hash,
		ExpiresAt: time.Now().UTC().Add(-time.Minute),
	}
	h := &Handler{profiles: store}
	mux := http.NewServeMux()
	h.Register(mux)

	body := `{"token":"` + raw + `","password":"newpassword1"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/reset-password", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
	if len(store.updatedHash) != 0 {
		t.Fatalf("password should not update for expired token")
	}
}

func TestHandleResetPasswordCompletesWhenSessionStoreCannotCommit(t *testing.T) {
	store := newMockAuthStore()
	p := &identitykit.Profile{ID: "p1", Email: "you@example.com"}
	store.byID["p1"] = p
	raw := "good-reset-token"
	hash := hashPasswordResetToken(raw)
	store.tokens[hash] = &PasswordResetToken{
		ID:        "tok1",
		ProfileID: "p1",
		TokenHash: hash,
		ExpiresAt: time.Now().UTC().Add(time.Hour),
	}
	sessions := scs.New()
	sessions.Store = commitFailureStore{}
	h := &Handler{profiles: store, sessions: sessions}
	mux := http.NewServeMux()
	h.Register(mux)
	endpoint := h.SessionMiddleware(mux)

	body := `{"token":"` + raw + `","password":"newpassword1"}`
	req := httptest.NewRequest(http.MethodPost, "/api/auth/reset-password", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	endpoint.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"ok":true}` {
		t.Fatalf("reset response = %d %s, want 200 ok", rec.Code, rec.Body.String())
	}
	if cookie := rec.Header().Get("Set-Cookie"); cookie != "" {
		t.Fatalf("reset created session cookie: %s", cookie)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(store.updatedHash[p.ID]), []byte("newpassword1")); err != nil {
		t.Fatalf("password was not updated: %v", err)
	}
	if store.tokens[hash].UsedAt == nil {
		t.Fatal("reset token was not consumed")
	}
	replay := httptest.NewRecorder()
	endpoint.ServeHTTP(replay, httptest.NewRequest(http.MethodPost, "/api/auth/reset-password", strings.NewReader(body)))
	if replay.Code != http.StatusBadRequest {
		t.Fatalf("replay status = %d, want 400", replay.Code)
	}
}

func TestKeyedLimiter(t *testing.T) {
	l := newKeyedLimiter(2, time.Minute)
	if !l.allow("a") {
		t.Fatal("expected first allow")
	}
	if !l.allow("a") {
		t.Fatal("expected second allow")
	}
	if l.allow("a") {
		t.Fatal("expected third allow to fail")
	}
	if !l.allow("b") {
		t.Fatal("expected different key to allow")
	}
}

func TestForgotPasswordRateLimitIsHandlerScoped(t *testing.T) {
	newMux := func() *http.ServeMux {
		h := &Handler{profiles: newMockAuthStore()}
		mux := http.NewServeMux()
		h.Register(mux)
		return mux
	}
	request := func(mux *http.ServeMux) int {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/forgot-password", strings.NewReader(`{"email":"invalid"}`))
		req.Header.Set("Content-Type", "application/json")
		req.RemoteAddr = "203.0.113.55:1234"
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec.Code
	}

	first := newMux()
	budget := PerReplicaLimit(10)
	for i := 0; i < budget; i++ {
		if status := request(first); status != http.StatusOK {
			t.Fatalf("request %d status = %d, want 200", i+1, status)
		}
	}
	if status := request(first); status != http.StatusTooManyRequests {
		t.Fatalf("exhausted handler status = %d, want 429", status)
	}
	if status := request(newMux()); status != http.StatusOK {
		t.Fatalf("fresh handler status = %d, want 200", status)
	}
}

func TestHandleResetPasswordRateLimitByIP(t *testing.T) {
	store := newMockAuthStore()
	h := &Handler{profiles: store}
	mux := http.NewServeMux()
	h.Register(mux)

	reqURL := "/api/auth/reset-password"
	body := `{"token":"bad-token","password":"newpassword1"}`
	var lastCode int
	for i := 0; i < 31; i++ {
		req := httptest.NewRequest(http.MethodPost, reqURL, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.RemoteAddr = "203.0.113.55:1234"
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		lastCode = rec.Code
	}
	if lastCode != http.StatusTooManyRequests {
		t.Fatalf("last status = %d, want 429 after exhausting IP bucket", lastCode)
	}
}
