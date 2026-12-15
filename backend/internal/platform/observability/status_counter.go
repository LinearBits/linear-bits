package observability

import (
	"net/http"
	"sync/atomic"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// StatusCounter counts 5xx answers so the ops alert worker can turn "the API
// is failing" into a page within a minute instead of a line in tomorrow's
// report. It is independent of Sentry: Middleware above is a no-op without a
// DSN, and an outage with no DSN is exactly the outage nobody would hear about.
type StatusCounter struct {
	fiveXX atomic.Int64
	total  atomic.Int64
}

// DefaultStatusCounter is the process-wide counter the transport wraps and the
// worker reads.
var DefaultStatusCounter = &StatusCounter{}

// Middleware records the status of every non-WebSocket response.
func (c *StatusCounter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if c == nil || IsWebSocketUpgrade(r) {
			next.ServeHTTP(w, r)
			return
		}
		recorder := &statusRecorder{ResponseWriter: w}
		// A 503 from a kill switch that is off is the feature drained on
		// purpose, not the API failing; see featureflags.WithClosedNote.
		ctx, sawClosedFlag := featureflags.WithClosedNote(r.Context())
		// A panic unwinds past this middleware to recoverPanic, which answers
		// 500 outside it; without the deferred count a handler panicking on
		// every request never reached the 5xx alert. ErrAbortHandler is a
		// deliberate abort, not a server error.
		defer func() {
			v := recover()
			c.total.Add(1)
			drained := v == nil && recorder.status == http.StatusServiceUnavailable && sawClosedFlag()
			if ((v != nil && v != http.ErrAbortHandler) || recorder.status >= 500) && !drained { //nolint:errorlint // sentinel compare on a recover() value
				c.fiveXX.Add(1)
			}
			if v != nil {
				panic(v)
			}
		}()
		next.ServeHTTP(recorder, r.WithContext(ctx))
	})
}

// Record counts one response by status without the middleware, for callers
// that answer outside the wrapped handler.
func (c *StatusCounter) Record(status int) {
	if c == nil {
		return
	}
	c.total.Add(1)
	if status >= 500 {
		c.fiveXX.Add(1)
	}
}

// Swap returns the counts accumulated since the previous Swap and resets them,
// so each worker tick sees exactly one window.
func (c *StatusCounter) Swap() (fiveXX, total int64) {
	if c == nil {
		return 0, 0
	}
	return c.fiveXX.Swap(0), c.total.Swap(0)
}
