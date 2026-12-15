package featureflags

import (
	"context"
	"sync/atomic"
)

// A kill switch that is off answers its routes 503 on purpose: the feature is
// drained, not failing. The 5xx-rate alert (observability.StatusCounter →
// opsalert) counted those answers, so pulling a switch during an incident
// paged as if the API were down. The counter puts a note in each request's
// context; Enabled marks it whenever a release flag answers off, and a 503 in
// a request that saw a closed flag is not counted as a server error.

type closedNoteKey struct{}

// WithClosedNote returns ctx carrying a fresh note, and a reader that reports
// whether any release flag answered off for a context derived from it.
// A ctx that already carries a note keeps it, so the status counter and the
// Sentry middleware nested inside it both read the one the flags mark.
func WithClosedNote(ctx context.Context) (context.Context, func() bool) {
	if note, ok := ctx.Value(closedNoteKey{}).(*atomic.Bool); ok {
		return ctx, note.Load
	}
	note := new(atomic.Bool)
	return context.WithValue(ctx, closedNoteKey{}, note), note.Load
}

func noteClosed(ctx context.Context) {
	if ctx == nil {
		return
	}
	if note, ok := ctx.Value(closedNoteKey{}).(*atomic.Bool); ok {
		note.Store(true)
	}
}
