package auth

import (
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/ratelimit"
)

// keyedLimiter is a bounded per-key token bucket backed by shared/ratelimit
// with zero background pruner goroutines.
type keyedLimiter struct {
	mu     sync.Mutex
	inner  *ratelimit.Keyed
	window time.Duration
	closed bool
}

const keyedLimiterMaxEntries = 16384

func newKeyedLimiter(max int, window time.Duration) *keyedLimiter {
	return newKeyedLimiterWithMax(max, window, keyedLimiterMaxEntries)
}

func newKeyedLimiterWithMax(max int, window time.Duration, maxEntries int) *keyedLimiter {
	if max < 1 {
		max = 1
	}
	if window <= 0 {
		window = time.Minute
	}
	return &keyedLimiter{
		inner:  ratelimit.NewKeyedWithMaxEntries(max, window, maxEntries),
		window: window,
	}
}

func (l *keyedLimiter) allow(key string) bool {
	if key == "" {
		key = "unknown"
	}
	l.mu.Lock()
	closed := l.closed
	inner := l.inner
	l.mu.Unlock()
	if closed || inner == nil {
		return false
	}
	return inner.Allow(key)
}

func (l *keyedLimiter) len() int {
	l.mu.Lock()
	inner := l.inner
	l.mu.Unlock()
	if inner == nil {
		return 0
	}
	return inner.Len()
}

func (l *keyedLimiter) close() {
	if l == nil {
		return
	}
	l.mu.Lock()
	l.closed = true
	l.inner = nil
	l.mu.Unlock()
}

// rollingHourCap admits at most max events in any rolling hour. keyedLimiter's
// token bucket refills while it spends, so "N per hour" there admits up to 2N
// in an hour; a spend ceiling needs the hard count. Per process, so a restart
// starts empty.
type rollingHourCap struct {
	mu       sync.Mutex
	max      int
	admitted []time.Time // within the last hour, oldest first
	refusing bool        // a refusal was already reported since the last admission
	now      func() time.Time
}

func newRollingHourCap(max int) *rollingHourCap {
	if max < 1 {
		max = 1
	}
	return &rollingHourCap{max: max, now: time.Now}
}

// take admits one event if the last hour has room. firstRefusal is true only
// for the first refusal after an admission, so a caller logging it writes one
// line per lockout rather than one per refused request.
func (c *rollingHourCap) take() (admitted, firstRefusal bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.now()
	expired := 0
	for expired < len(c.admitted) && now.Sub(c.admitted[expired]) >= time.Hour {
		expired++
	}
	c.admitted = c.admitted[expired:]
	if len(c.admitted) < c.max {
		c.admitted = append(c.admitted, now)
		c.refusing = false
		return true, false
	}
	firstRefusal = !c.refusing
	c.refusing = true
	return false, firstRefusal
}

// refund returns the most recent admission, for an event that did not happen.
func (c *rollingHourCap) refund() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if n := len(c.admitted); n > 0 {
		c.admitted = c.admitted[:n-1]
	}
}
