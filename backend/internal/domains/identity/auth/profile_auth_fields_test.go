package auth

import (
	"context"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type authFieldsStore struct {
	*mockAuthStore
	profiles   map[string]identitykit.Profile
	fields     identitykit.AuthFields
	loads      int
	epochReads int
	byIDReads  int
}

func (s *authFieldsStore) ProfileWithAuthFields(_ context.Context, id string) (*identitykit.Profile, identitykit.AuthFields, error) {
	s.loads++
	p, ok := s.profiles[id]
	if !ok {
		return nil, identitykit.AuthFields{}, nil
	}
	return &p, s.fields, nil
}

func (s *authFieldsStore) SessionEpoch(context.Context, string) (int, error) {
	s.epochReads++
	return 0, nil
}

func (s *authFieldsStore) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	s.byIDReads++
	return nil, nil
}

func TestProfileAndEpochLoadsProfileAndAuthFieldsInOneRead(t *testing.T) {
	verified := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	store := &authFieldsStore{
		mockAuthStore: newMockAuthStore(),
		profiles: map[string]identitykit.Profile{
			"staff": {ID: "staff", AdminRole: identitykit.RoleAdmin, Email: "a@linearbits.com"},
			"guest": {ID: "guest", IsAnonymous: true},
		},
		fields: identitykit.AuthFields{
			SessionEpoch:    3,
			AdminModules:    []byte(`{"content":"manage"}`),
			EmailVerifiedAt: &verified,
		},
	}
	h := &Handler{profiles: store, authCache: newAuthProfileCache()}
	ctx := context.Background()

	p, epoch, err := h.profileAndEpoch(ctx, "staff")
	if err != nil || p == nil {
		t.Fatalf("profileAndEpoch = %v, %v", p, err)
	}
	if epoch != 3 {
		t.Fatalf("epoch = %d, want 3", epoch)
	}
	if got := p.AdminModules[identitykit.ModuleContent]; got != identitykit.GrantManage {
		t.Fatalf("content grant = %q, want manage", got)
	}
	if p.EmailVerifiedAt == nil || !p.EmailVerifiedAt.Equal(verified) {
		t.Fatalf("EmailVerifiedAt = %v, want %v", p.EmailVerifiedAt, verified)
	}
	if _, _, err := h.profileAndEpoch(ctx, "staff"); err != nil {
		t.Fatal(err)
	}
	if store.loads != 1 || store.epochReads != 0 || store.byIDReads != 0 {
		t.Fatalf("loads=%d epochReads=%d byIDReads=%d, want one combined read then a cache hit",
			store.loads, store.epochReads, store.byIDReads)
	}

	guest, epoch, err := h.profileAndEpoch(ctx, "guest")
	if err != nil || guest == nil || epoch != 3 {
		t.Fatalf("guest = %v, epoch %d, err %v", guest, epoch, err)
	}
	if guest.AdminModules != nil || guest.EmailVerifiedAt != nil {
		t.Fatalf("anonymous profile got account flags: %+v", guest)
	}

	missing, epoch, err := h.profileAndEpoch(ctx, "missing")
	if err != nil || missing != nil || epoch != 0 {
		t.Fatalf("missing = %v, epoch %d, err %v; want nil, 0, nil", missing, epoch, err)
	}
}
