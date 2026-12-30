package auth

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestSeededTestUserEmails(t *testing.T) {
	emails := SeededTestUserEmails()
	if len(emails) != 20 {
		t.Fatalf("count = %d, want 20", len(emails))
	}
	if emails[0] != "test1@linearbits.com" || emails[19] != "test20@linearbits.com" {
		t.Fatalf("range = %q .. %q", emails[0], emails[19])
	}
	for _, email := range emails {
		if !IsSeededTestEmail(email) {
			t.Fatalf("reserved email %q was rejected", email)
		}
	}
	for _, email := range []string{
		"test0@linearbits.com",
		"test21@linearbits.com",
		"test01@linearbits.com",
		"test1@example.com",
		"admin@linearbits.com",
	} {
		if IsSeededTestEmail(email) {
			t.Fatalf("non-reserved email %q was accepted", email)
		}
	}
}

type mockSeededTestStore struct {
	byEmail   map[string]*identitykit.Profile
	hashes    map[string]string
	created   []string
	updated   []string
	marked    []string
	verified  []string
	updateErr error
}

func newMockSeededTestStore() *mockSeededTestStore {
	return &mockSeededTestStore{
		byEmail: map[string]*identitykit.Profile{},
		hashes:  map[string]string{},
	}
}

func (m *mockSeededTestStore) ProfileByEmail(_ context.Context, email string) (*identitykit.Profile, string, error) {
	p := m.byEmail[email]
	if p == nil {
		return nil, "", nil
	}
	return p, m.hashes[email], nil
}

func (m *mockSeededTestStore) CreatePasswordUser(_ context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	p := &identitykit.Profile{
		ID:          "id-" + email,
		Email:       email,
		Username:    username,
		DisplayName: displayName,
	}
	m.byEmail[email] = p
	m.hashes[email] = passwordHash
	m.created = append(m.created, email)
	return &identitykit.GuestSession{ProfileID: p.ID, Profile: *p}, nil
}

func (m *mockSeededTestStore) UpdatePasswordHashByID(_ context.Context, profileID, passwordHash string) error {
	if m.updateErr != nil {
		return m.updateErr
	}
	for email, p := range m.byEmail {
		if p.ID == profileID {
			m.hashes[email] = passwordHash
			m.updated = append(m.updated, email)
			return nil
		}
	}
	return fmt.Errorf("profile not found for %s", profileID)
}

func (m *mockSeededTestStore) MarkTestByEmail(_ context.Context, email string) (bool, error) {
	p := m.byEmail[email]
	if p == nil {
		return false, nil
	}
	p.IsTest = true
	m.marked = append(m.marked, email)
	return true, nil
}

func (m *mockSeededTestStore) MarkEmailVerifiedByEmail(_ context.Context, email string) error {
	if m.byEmail[email] == nil {
		return fmt.Errorf("profile not found for %s", email)
	}
	m.verified = append(m.verified, email)
	return nil
}

func allowSeededTestUsers(t *testing.T) {
	t.Helper()
	t.Setenv("APP_ENV", "development")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "")
}

func TestBootstrapSeededTestUsersCreatesAndMarksAll(t *testing.T) {
	allowSeededTestUsers(t)
	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	store := newMockSeededTestStore()
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 20 {
		t.Fatalf("created = %d, want 20", len(store.created))
	}
	if len(store.updated) != 0 {
		t.Fatalf("updated = %v, want none", store.updated)
	}
	if len(store.marked) != 20 {
		t.Fatalf("marked = %d, want 20", len(store.marked))
	}
	if len(store.verified) != 20 {
		t.Fatalf("verified = %d, want 20", len(store.verified))
	}
	for i := 1; i <= 20; i++ {
		email := fmt.Sprintf("test%d@linearbits.com", i)
		p := store.byEmail[email]
		if p == nil || !p.IsTest {
			t.Fatalf("%s was not created and marked", email)
		}
		if p.Username != fmt.Sprintf("test%d", i) {
			t.Fatalf("%s username = %q", email, p.Username)
		}
		if err := bcrypt.CompareHashAndPassword([]byte(store.hashes[email]), []byte("correct-horse-battery")); err != nil {
			t.Fatalf("%s password hash does not match env: %v", email, err)
		}
	}
}

func TestBootstrapSeededTestUsersSyncsPasswordAndKeepsFlag(t *testing.T) {
	allowSeededTestUsers(t)
	oldHash, err := bcrypt.GenerateFromPassword([]byte("old-password-value"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	store := newMockSeededTestStore()
	store.byEmail["test1@linearbits.com"] = &identitykit.Profile{ID: "id-test1", Email: "test1@linearbits.com"}
	store.hashes["test1@linearbits.com"] = string(oldHash)

	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 19 {
		t.Fatalf("created = %d, want 19 remaining accounts", len(store.created))
	}
	if len(store.updated) != 1 || store.updated[0] != "test1@linearbits.com" {
		t.Fatalf("updated = %v, want test1 only", store.updated)
	}
	if !store.byEmail["test1@linearbits.com"].IsTest {
		t.Fatal("existing test1 was not marked is_test")
	}
	if len(store.verified) != 20 {
		t.Fatalf("verified = %d, want existing and new accounts activated", len(store.verified))
	}
	if err := bcrypt.CompareHashAndPassword([]byte(store.hashes["test1@linearbits.com"]), []byte("correct-horse-battery")); err != nil {
		t.Fatalf("test1 password was not synced: %v", err)
	}
}

func TestBootstrapSeededTestUsersRefusesProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	store := newMockSeededTestStore()
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 0 {
		t.Fatalf("created = %v, want none in production", store.created)
	}
	if len(store.verified) != 0 {
		t.Fatalf("verified = %v, want none in production", store.verified)
	}
	if !SeededTestUsersForbidden() {
		t.Fatal("production must forbid seeded test users")
	}
}

func TestBootstrapSeededTestUsersSkipsWhenPasswordUnset(t *testing.T) {
	t.Setenv(seededTestUserPasswordEnv, "")
	store := newMockSeededTestStore()
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 0 {
		t.Fatalf("created = %v, want none without password env", store.created)
	}
}

func TestBootstrapSeededTestUsersLeavesMatchingPassword(t *testing.T) {
	allowSeededTestUsers(t)
	hash, err := bcrypt.GenerateFromPassword([]byte("correct-horse-battery"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	store := newMockSeededTestStore()
	for i := 1; i <= 20; i++ {
		email := fmt.Sprintf("test%d@linearbits.com", i)
		store.byEmail[email] = &identitykit.Profile{ID: "id-" + email, Email: email, IsTest: true}
		store.hashes[email] = string(hash)
	}
	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 0 || len(store.updated) != 0 {
		t.Fatalf("created=%v updated=%v, want no writes when hash already matches", store.created, store.updated)
	}
	if len(store.marked) != 20 {
		t.Fatalf("marked = %d, want every reserved account re-flagged", len(store.marked))
	}
}

func TestBootstrapSeededTestUsersSyncsOnlyMismatchedPasswords(t *testing.T) {
	allowSeededTestUsers(t)
	matchingHash, err := bcrypt.GenerateFromPassword([]byte("correct-horse-battery"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	staleHash, err := bcrypt.GenerateFromPassword([]byte("old-password-value"), bcryptCost)
	if err != nil {
		t.Fatal(err)
	}
	store := newMockSeededTestStore()
	for i := 1; i <= 20; i++ {
		email := fmt.Sprintf("test%d@linearbits.com", i)
		store.byEmail[email] = &identitykit.Profile{ID: "id-" + email, Email: email, IsTest: true}
		store.hashes[email] = string(matchingHash)
	}
	store.hashes["test2@linearbits.com"] = string(staleHash)

	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.updated) != 1 || store.updated[0] != "test2@linearbits.com" {
		t.Fatalf("updated = %v, want test2 only", store.updated)
	}
}

func TestBootstrapSeededTestUsersSkipsShortPassword(t *testing.T) {
	t.Setenv(seededTestUserPasswordEnv, "short")
	store := newMockSeededTestStore()
	BootstrapSeededTestUsers(context.Background(), store)
	if len(store.created) != 0 {
		t.Fatalf("created = %v, want none for a short password", store.created)
	}
}

func TestBootstrapSeededTestUsersMarksWhenPasswordUpdateFails(t *testing.T) {
	allowSeededTestUsers(t)
	store := newMockSeededTestStore()
	store.byEmail["test1@linearbits.com"] = &identitykit.Profile{ID: "id-test1", Email: "test1@linearbits.com"}
	store.hashes["test1@linearbits.com"] = "not-a-bcrypt-hash"
	store.updateErr = fmt.Errorf("database unavailable")
	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	BootstrapSeededTestUsers(context.Background(), store)
	if !store.byEmail["test1@linearbits.com"].IsTest {
		t.Fatal("is_test must still be set when password sync fails")
	}
	if len(store.updated) != 0 {
		t.Fatalf("updated = %v, want none after a failed password write", store.updated)
	}
}

func TestBootstrapSeededTestUsersRetriesWithoutUsername(t *testing.T) {
	allowSeededTestUsers(t)
	t.Setenv(seededTestUserPasswordEnv, "correct-horse-battery")
	store := newMockSeededTestStore()
	wrapped := &usernameRetryStore{mockSeededTestStore: store}
	BootstrapSeededTestUsers(context.Background(), wrapped)
	if !strings.Contains(strings.Join(store.created, ","), "test1@linearbits.com") {
		t.Fatalf("test1 was not created after username conflict: %v", store.created)
	}
	if store.byEmail["test1@linearbits.com"].Username != "" {
		t.Fatal("username-conflict retry should create without a username")
	}
}

type usernameRetryStore struct {
	*mockSeededTestStore
}

func (s *usernameRetryStore) CreatePasswordUser(ctx context.Context, email, username, passwordHash, displayName string) (*identitykit.GuestSession, error) {
	if email == "test1@linearbits.com" && username != "" {
		return nil, identitykit.ErrUsernameTaken
	}
	return s.mockSeededTestStore.CreatePasswordUser(ctx, email, username, passwordHash, displayName)
}
