package auth

import (
	"container/list"
	"sync"
	"time"

	"golang.org/x/time/rate"
)

type keyedLimiterEntry struct {
	key      string
	lim      *rate.Limiter
	lastSeen time.Time
	elem     *list.Element
}

// keyedLimiter is a simple per-key token bucket (IP or email).
type keyedLimiter struct {
	mu      sync.Mutex
	entries map[string]*keyedLimiterEntry
	// recency orders entries most recently seen first, so a full table can
	// forget its stalest key in O(1).
	recency    *list.List
	sweepTimer *time.Timer
	limit      rate.Limit
	burst      int
	window     time.Duration
	lastSweep  time.Time
	maxEntries int
	closed     bool
}

const keyedLimiterMaxEntries = 16384

func newKeyedLimiter(max int, window time.Duration) *keyedLimiter {
	if max < 1 {
		max = 1
	}
	if window <= 0 {
		window = time.Minute
	}
	limit := rate.Every(window / time.Duration(max))
	return &keyedLimiter{
		entries:    make(map[string]*keyedLimiterEntry),
		recency:    list.New(),
		limit:      limit,
		burst:      max,
		window:     window,
		maxEntries: keyedLimiterMaxEntries,
	}
}

func (l *keyedLimiter) allow(key string) bool {
	if key == "" {
		key = "unknown"
	}
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed {
		return false
	}
	if now.Sub(l.lastSweep) >= l.window {
		l.sweepLocked(now)
		l.lastSweep = now
	}
	entry, ok := l.entries[key]
	if !ok {
		// Keep attacker-controlled keys from growing this process without bound:
		// a full table forgets the key seen least recently. Unseen keys used to
		// share one overflow bucket instead, so a flood of distinct identifiers
		// kept it empty and every new caller's login was refused sitewide.
		// Evicting a key re-grants it a full budget, but pushing one key out
		// costs maxEntries fresher keys, each past the per-address limits.
		if len(l.entries) >= l.maxEntries {
			if oldest := l.recency.Back(); oldest != nil {
				l.removeLocked(oldest.Value.(*keyedLimiterEntry))
			}
		}
		entry = &keyedLimiterEntry{
			key:      key,
			lim:      rate.NewLimiter(l.limit, l.burst),
			lastSeen: now,
		}
		entry.elem = l.recency.PushFront(entry)
		l.entries[key] = entry
		if l.sweepTimer == nil {
			l.sweepTimer = time.AfterFunc(l.window, l.sweepIdle)
		}
	} else {
		l.recency.MoveToFront(entry.elem)
	}
	entry.lastSeen = now
	return entry.lim.Allow()
}

func (l *keyedLimiter) removeLocked(e *keyedLimiterEntry) {
	l.recency.Remove(e.elem)
	delete(l.entries, e.key)
}

func (l *keyedLimiter) sweepLocked(now time.Time) {
	cutoff := l.window * 2
	for elem := l.recency.Back(); elem != nil; {
		prev := elem.Prev()
		e := elem.Value.(*keyedLimiterEntry)
		if now.Sub(e.lastSeen) < cutoff {
			break
		}
		l.removeLocked(e)
		elem = prev
	}
}

func (l *keyedLimiter) sweepIdle() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed {
		return
	}
	now := time.Now()
	l.sweepLocked(now)
	l.lastSweep = now
	if len(l.entries) == 0 {
		l.sweepTimer = nil
		return
	}
	l.sweepTimer = time.AfterFunc(l.window, l.sweepIdle)
}

func (l *keyedLimiter) close() {
	if l == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.closed = true
	if l.sweepTimer != nil {
		l.sweepTimer.Stop()
		l.sweepTimer = nil
	}
	l.entries = nil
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
