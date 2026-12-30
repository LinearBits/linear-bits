package feedback

import (
	"sync"
	"time"

	"golang.org/x/time/rate"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Rationing attached captures.
//
// POST /api/feedback is unauthenticated by design — the most valuable bug report
// is often the one from somebody who could not finish signing up. Before this
// feature that endpoint accepted a few kilobytes of text on a 5/minute/IP
// budget. It now accepts megabytes of image on the same budget, which is a
// hundredfold increase in what one IP can write into the primary database per
// allowed request, and the transport limiter cannot tell the two apart: it runs
// before the body is read.
//
// So the attachment gets its own, much tighter budget, applied in the handler
// where the body is known. Going over it drops the picture and keeps the report,
// exactly like every other rejection path — someone filing their twenty-first
// screenshot in an hour is either abusing us or having a very bad day, and
// neither is a reason to lose their words.
const (
	defaultCaptureBudgetPerHour = 20
	captureBudgetWindow         = time.Hour
	// Entries idle for this long are dropped so the map cannot grow with the
	// number of IPs that have ever attached a screenshot.
	captureBudgetIdleTTL = 2 * time.Hour
	// captureBudgetMaxEntries caps the table. The idle TTL alone keeps two hours
	// of distinct source addresses, which an address-rotating flood can make
	// arbitrarily many; past the cap unseen addresses share one bucket.
	captureBudgetMaxEntries = 16384
)

type captureBudgetEntry struct {
	lim      *rate.Limiter
	lastSeen time.Time
}

type captureBudget struct {
	mu         sync.Mutex
	entries    map[string]*captureBudgetEntry
	overflow   *rate.Limiter
	maxEntries int
	limit      rate.Limit
	burst      int
	lastSweep  time.Time
	now        func() time.Time
}

func newCaptureBudget(max int, window time.Duration) *captureBudget {
	if max < 1 {
		max = 1
	}
	limit := rate.Every(window / time.Duration(max))
	return &captureBudget{
		entries:    make(map[string]*captureBudgetEntry),
		overflow:   rate.NewLimiter(limit, max),
		maxEntries: captureBudgetMaxEntries,
		limit:      limit,
		burst:      max,
		now:        time.Now,
	}
}

func newCaptureBudgetFromEnv() *captureBudget {
	return newCaptureBudget(
		config.Int("FEEDBACK_CAPTURE_BUDGET_PER_HOUR", defaultCaptureBudgetPerHour, 1, 10_000),
		captureBudgetWindow,
	)
}

// allow reports whether this client may attach another capture. A nil budget
// allows everything: a handler constructed without one must not silently start
// refusing attachments.
func (b *captureBudget) allow(ip string) bool {
	if b == nil {
		return true
	}
	// An unresolvable client address is shared by every such request, so keying
	// on it would let one caller exhaust everybody else's budget.
	if ip == "" {
		return true
	}
	now := b.now()

	b.mu.Lock()
	defer b.mu.Unlock()

	if now.Sub(b.lastSweep) >= captureBudgetWindow {
		for key, entry := range b.entries {
			if now.Sub(entry.lastSeen) >= captureBudgetIdleTTL {
				delete(b.entries, key)
			}
		}
		b.lastSweep = now
	}

	entry, ok := b.entries[ip]
	if !ok {
		if len(b.entries) >= b.maxEntries {
			return b.overflow.AllowN(now, 1)
		}
		entry = &captureBudgetEntry{lim: rate.NewLimiter(b.limit, b.burst)}
		b.entries[ip] = entry
	}
	entry.lastSeen = now
	return entry.lim.AllowN(now, 1)
}
