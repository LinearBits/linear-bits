package dbosrt

import (
	"context"
	"testing"
)

func TestNewReturnsNilWhenPoolUnset(t *testing.T) {
	t.Parallel()
	rt, err := New(context.Background(), Config{AppName: "test"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if rt != nil {
		t.Fatal("expected nil runtime when SystemDBPool is nil")
	}
	if rt.Context() != nil {
		t.Fatal("expected nil context")
	}
	if err := rt.Launch(); err != nil {
		t.Fatalf("nil Launch: %v", err)
	}
	if err := rt.Shutdown(); err != nil {
		t.Fatalf("nil Shutdown: %v", err)
	}
}
