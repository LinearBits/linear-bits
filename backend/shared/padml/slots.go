package padml

import (
	"context"
	"math/rand/v2"
	"net"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
)

func newPadMLHTTPClient(timeout time.Duration) *http.Client {
	var transport http.RoundTripper
	if base, ok := http.DefaultTransport.(*http.Transport); ok {
		cloned := base.Clone()
		cloned.DialContext = (&net.Dialer{
			Timeout:   10 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext
		cloned.TLSHandshakeTimeout = 10 * time.Second
		cloned.ResponseHeaderTimeout = timeout
		transport = cloned
	} else {
		transport = http.DefaultTransport
	}
	return egress.NewClient(egress.Options{
		Name:       "padml",
		Timeout:    timeout,
		NoRedirect: true,
		Transport:  transport,
	})
}

// predictBackoffWait is a smaller-scale relative of resumeopenai's
// backoffWait (shared/llm/openai.go): same bounded-exponential-
// plus-deterministic-jitter shape, clamped to whatever budget remains on ctx,
// but tuned for an internal service inside a tight ~2s soft budget rather than
// a public rate-limited API — resumeopenai's 250ms base would burn most of
// that budget sleeping instead of retrying (and would starve
// minPredictRetryBudget's headroom check almost immediately).
func predictBackoffWait(ctx context.Context, attempt int) error {
	base := time.Duration(40*(1<<uint(attempt-1))) * time.Millisecond
	if base > 500*time.Millisecond {
		base = 500 * time.Millisecond
	}
	// Fix: check equal jitter cleanly without dead assignment.
	wait := base/2 + time.Duration(rand.Int64N(int64(max(base/2, time.Millisecond)))) //nolint:gosec // non-crypto retry backoff jitter
	if dl, ok := ctx.Deadline(); ok {
		if remaining := time.Until(dl); remaining < wait {
			wait = remaining
		}
	}
	if wait <= 0 {
		return ctx.Err()
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

func (c *Client) acquirePredictSlot(ctx context.Context) error {
	if loadSheddingEnabled(ctx) {
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
		}
		select {
		case c.predictSlots <- struct{}{}:
			return nil
		default:
			return ErrOverloaded
		}
	}
	select {
	case c.predictSlots <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (c *Client) releasePredictSlot() {
	<-c.predictSlots
}

// The Python service does not currently cancel executor work when its HTTP
// caller disconnects. Keep the local lease until that server-side predict
// budget expires so replacement soft calls shed instead of piling onto an
// abandoned worker.
func (c *Client) quarantinePredictSlot(dispatchedAt time.Time) {
	remaining := predictSlotQuarantineRemaining(c.orphanSlotHold, time.Since(dispatchedAt))
	if remaining <= 0 {
		c.releasePredictSlot()
		return
	}
	time.AfterFunc(remaining, c.releasePredictSlot)
}

func predictSlotQuarantineRemaining(hold, elapsed time.Duration) time.Duration {
	if hold > loadShedSlotHold {
		hold = loadShedSlotHold
	}
	remaining := hold - elapsed
	if remaining <= 0 {
		return 0
	}
	return remaining
}
