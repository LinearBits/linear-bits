package auth

import (
	"context"
	"errors"
	"testing"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type epochAuthStore struct {
	*mockAuthStore
	epochs map[string]int
}

func (m *epochAuthStore) SessionEpoch(_ context.Context, id string) (int, error) {
	return m.epochs[id], nil
}

func TestStopImpersonationRefusesRevokedAdminSession(t *testing.T) {
	store := &epochAuthStore{mockAuthStore: newMockAuthStore(), epochs: map[string]int{"admin-id": 3, "target-id": 1}}
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id"}
	store.byID["target-id"] = &identitykit.Profile{ID: "target-id"}
	manager := scs.New()
	h := &Handler{profiles: store, sessions: manager}

	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, sessionProfileKey, "admin-id")
	manager.Put(ctx, sessionEpochKey, 3)
	if err := h.StartImpersonation(ctx, "target-id"); err != nil {
		t.Fatal(err)
	}

	// The admin is force-logged-out while impersonating.
	store.epochs["admin-id"] = 4
	if _, err := h.StopImpersonation(ctx); !errors.Is(err, errSessionRevoked) {
		t.Fatalf("StopImpersonation err = %v, want errSessionRevoked", err)
	}
	if got := manager.GetString(ctx, sessionProfileKey); got != "target-id" {
		t.Fatalf("session profile = %q, admin identity must not be restored", got)
	}

	store.epochs["admin-id"] = 3
	stopped, err := h.StopImpersonation(ctx)
	if err != nil || !stopped {
		t.Fatalf("StopImpersonation = %v, %v", stopped, err)
	}
	if got := manager.GetString(ctx, sessionProfileKey); got != "admin-id" {
		t.Fatalf("session profile = %q, want admin-id", got)
	}
	if manager.Exists(ctx, impersonatorEpochKey) {
		t.Fatal("impersonator epoch must be cleared after stop")
	}
}

func TestSessionStillValid(t *testing.T) {
	store := &epochAuthStore{mockAuthStore: newMockAuthStore(), epochs: map[string]int{"guest": 2}}
	manager := scs.New()
	h := &Handler{profiles: store, sessions: manager}
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, sessionEpochKey, 1)
	if h.sessionStillValid(ctx, "guest") {
		t.Fatal("a session older than the profile epoch must not be valid")
	}
	manager.Put(ctx, sessionEpochKey, 2)
	if !h.sessionStillValid(ctx, "guest") {
		t.Fatal("a current session must be valid")
	}
}
