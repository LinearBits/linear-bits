package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"
	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type conflictSignupStore struct{ *mockAuthStore }

func (*conflictSignupStore) CreatePasswordUser(context.Context, string, string, string, string) (*identitykit.GuestSession, error) {
	return nil, identitykit.ErrEmailTaken
}

func TestAdoptExistingPasswordOnEmailConflict(t *testing.T) {
	store := newMockAuthStore()
	hash, err := bcrypt.GenerateFromPassword([]byte("correct-horse"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	store.byEmail["sam@example.com"] = &identitykit.Profile{ID: "acct-1", Email: "sam@example.com"}
	store.hashes["sam@example.com"] = string(hash)
	h := &Handler{profiles: store}

	sess, ok := h.adoptExistingPasswordOnEmailConflict(context.Background(), "sam@example.com", "correct-horse")
	if !ok || sess == nil || sess.ProfileID != "acct-1" {
		t.Fatalf("wanted existing account merge, got ok=%v sess=%#v", ok, sess)
	}
	if _, ok := h.adoptExistingPasswordOnEmailConflict(context.Background(), "sam@example.com", "wrong-password"); ok {
		t.Fatal("wrong password must not adopt the existing account")
	}
}

func TestSignupWithExistingPasswordDoesNotReportCreatedAccount(t *testing.T) {
	store := &conflictSignupStore{mockAuthStore: newMockAuthStore()}
	p := &identitykit.Profile{ID: "acct-1", Email: "sam@example.com", DisplayName: "Sam"}
	store.byEmail[p.Email] = p
	store.byID[p.ID] = p
	hash, err := bcrypt.GenerateFromPassword([]byte("correct-horse"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	store.hashes[p.Email] = string(hash)
	h := &Handler{profiles: store, sessions: scs.New(), passwordSignupLimit: newKeyedLimiter(10, time.Hour)}
	mux := http.NewServeMux()
	h.Register(mux)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/signup", strings.NewReader(`{"email":"sam@example.com","password":"correct-horse","display_name":"Sam","accept_terms":true}`))
	response := httptest.NewRecorder()
	h.SessionMiddleware(mux).ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"profile_id":"acct-1"`) || strings.Contains(response.Body.String(), `"account_created":true`) {
		t.Fatalf("merged signup response = %d %s", response.Code, response.Body.String())
	}
}

type signupErrorStore struct {
	*mockAuthStore
	err error
}

func (s *signupErrorStore) CreatePasswordUser(context.Context, string, string, string, string) (*identitykit.GuestSession, error) {
	return nil, s.err
}

// Email and username collisions must be indistinguishable to the caller so
// signup cannot be used to probe which addresses or handles hold an account.
func TestSignupConflictRepliesAreIdenticalForEachTakenField(t *testing.T) {
	cases := []struct {
		name string
		err  error
		code int
		body string
	}{
		{"email taken", identitykit.ErrEmailTaken, http.StatusConflict, "could not create account with those details"},
		{"wrapped username taken", fmt.Errorf("create: %w", identitykit.ErrUsernameTaken), http.StatusConflict, "could not create account with those details"},
		{"unrelated failure", errors.New("username already registered"), http.StatusInternalServerError, "could not create account"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &signupErrorStore{mockAuthStore: newMockAuthStore(), err: tc.err}
			h := &Handler{profiles: store, sessions: scs.New(), passwordSignupLimit: newKeyedLimiter(10, time.Hour)}
			mux := http.NewServeMux()
			h.Register(mux)
			request := httptest.NewRequest(http.MethodPost, "/api/auth/signup", strings.NewReader(`{"email":"sam@example.com","username":"sam","password":"correct-horse","accept_terms":true}`))
			response := httptest.NewRecorder()
			h.SessionMiddleware(mux).ServeHTTP(response, request)
			if response.Code != tc.code || !strings.Contains(response.Body.String(), `"`+tc.body+`"`) {
				t.Fatalf("signup response = %d %s, want %d %q", response.Code, response.Body.String(), tc.code, tc.body)
			}
		})
	}
}
