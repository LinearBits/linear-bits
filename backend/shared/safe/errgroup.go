package safe

import (
	"context"
	"fmt"

	"golang.org/x/sync/errgroup"
)

// PanicError wraps a panic recovered inside ErrGroup.Go so callers receive a
// structured error instead of crashing the process.
type PanicError struct {
	Name      string
	Recovered any
}

func (e *PanicError) Error() string {
	return fmt.Sprintf("panic in goroutine %q: %v", e.Name, e.Recovered)
}

// ErrGroup wraps golang.org/x/sync/errgroup.Group with automatic panic recovery
// routed through safe's registered PanicHandler.
type ErrGroup struct {
	group *errgroup.Group
	ctx   context.Context
}

// NewErrGroup returns a panic-safe ErrGroup bound to a derived context that
// cancels when the first goroutine returns a non-nil error (or panics).
func NewErrGroup(ctx context.Context) (*ErrGroup, context.Context) {
	if ctx == nil {
		ctx = context.Background()
	}
	g, gctx := errgroup.WithContext(ctx)
	return &ErrGroup{group: g, ctx: gctx}, gctx
}

// SetLimit limits the number of active goroutines in this group.
func (g *ErrGroup) SetLimit(n int) {
	g.group.SetLimit(n)
}

// Go launches fn in a goroutine with panic recovery via reportPanic.
func (g *ErrGroup) Go(name string, fn func(ctx context.Context) error) {
	g.group.Go(func() (err error) {
		defer func() {
			if r := recover(); r != nil {
				reportPanic(g.ctx, name, r)
				err = &PanicError{Name: name, Recovered: r}
			}
		}()
		return fn(g.ctx)
	})
}

// Wait blocks until all goroutines finish and returns the first non-nil error.
func (g *ErrGroup) Wait() error {
	return g.group.Wait()
}
