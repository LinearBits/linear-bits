package safe

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
)

func TestErrGroupRecoversPanicAndCancelsSiblings(t *testing.T) {
	var reported atomic.Bool
	SetPanicHandler(func(_ context.Context, name string, recovered any, stack []byte) {
		if name == "boom" && recovered == "kaboom" && len(stack) > 0 {
			reported.Store(true)
		}
	})
	t.Cleanup(func() { SetPanicHandler(nil) })

	g, _ := NewErrGroup(context.Background())
	g.Go("boom", func(context.Context) error {
		panic("kaboom")
	})
	g.Go("ok", func(ctx context.Context) error {
		<-ctx.Done()
		return ctx.Err()
	})

	err := g.Wait()
	var pe *PanicError
	if !errors.As(err, &pe) {
		t.Fatalf("expected PanicError, got %v", err)
	}
	if pe.Name != "boom" {
		t.Errorf("PanicError.Name = %q, want boom", pe.Name)
	}
	if !reported.Load() {
		t.Error("expected PanicHandler to be invoked with stack")
	}
}
