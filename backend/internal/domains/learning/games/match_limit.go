package games

import (
	"sync"
	"time"

	"golang.org/x/time/rate"
)

// matchSubmitsPerHour is well above a human playing back-to-back duels.
const matchSubmitsPerHour = 60

// matchResultsPerDay caps the results that rate an account per day. Each one
// pays XP and moves rating and streaks, and only the caller's own row is
// checked, so the hourly bound alone let a script bank 1,440 wins a day.
const matchResultsPerDay = 100

const profileLimiterMaxEntries = 16384

type profileLimiterEntry struct {
	lim      *rate.Limiter
	lastSeen time.Time
}

// profileLimiter is a per-profile token bucket, the same shape as auth's
// keyedLimiter: stale entries are swept, and once the table is full unseen keys
// share one fail-closed bucket.
type profileLimiter struct {
	mu        sync.Mutex
	entries   map[string]*profileLimiterEntry
	overflow  *rate.Limiter
	limit     rate.Limit
	burst     int
	window    time.Duration
	lastSweep time.Time
}

func newProfileLimiter(max int, window time.Duration) *profileLimiter {
	if max < 1 {
		max = 1
	}
	limit := rate.Every(window / time.Duration(max))
	return &profileLimiter{
		entries:  make(map[string]*profileLimiterEntry),
		overflow: rate.NewLimiter(limit, max),
		limit:    limit,
		burst:    max,
		window:   window,
	}
}

func (l *profileLimiter) allow(key string) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastSweep) >= l.window {
		for k, e := range l.entries {
			if now.Sub(e.lastSeen) >= l.window*2 {
				delete(l.entries, k)
			}
		}
		l.lastSweep = now
	}
	entry, ok := l.entries[key]
	if !ok {
		if len(l.entries) >= profileLimiterMaxEntries {
			return l.overflow.Allow()
		}
		entry = &profileLimiterEntry{lim: rate.NewLimiter(l.limit, l.burst)}
		l.entries[key] = entry
	}
	entry.lastSeen = now
	return entry.lim.Allow()
}
