package profile

import (
	"container/list"
	"net/http"
	"sync"
	"time"

	"golang.org/x/time/rate"

	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Public profile lookups (single + bulk) share one per-IP bucket so an
// unauthenticated walker cannot fan out across /api/profiles/{id} after the
// bulk ids= gate required sign-in.
const (
	profileLookupBurst  = 60
	profileLookupWindow = time.Minute
	// profileLookupMaxEntries caps the per-IP table. Source addresses are
	// attacker-controlled behind a trusted proxy header, so past this size the
	// least-recently-seen bucket is evicted in O(1) via an LRU list instead of
	// allocating forever or scanning O(N) under the mutex.
	profileLookupMaxEntries = 16384
)

type lookupLimiterEntry struct {
	ip       string
	lim      *rate.Limiter
	lastSeen time.Time
	elem     *list.Element
}

type profileLookupLimiter struct {
	mu        sync.Mutex
	entries   map[string]*lookupLimiterEntry
	order     *list.List // front = most recently seen, back = least recently seen
	maxSize   int
	limit     rate.Limit
	burst     int
	window    time.Duration
	lastSweep time.Time
}

func newProfileLookupLimiter() *profileLookupLimiter {
	return &profileLookupLimiter{
		entries: make(map[string]*lookupLimiterEntry),
		order:   list.New(),
		maxSize: profileLookupMaxEntries,
		limit:   rate.Every(profileLookupWindow / time.Duration(profileLookupBurst)),
		burst:   profileLookupBurst,
		window:  profileLookupWindow,
	}
}

func (l *profileLookupLimiter) allow(ip string) bool {
	if l == nil {
		return true
	}
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()

	if l.entries == nil {
		l.entries = make(map[string]*lookupLimiterEntry)
	}
	if l.order == nil {
		l.order = list.New()
	}

	if now.Sub(l.lastSweep) >= l.window {
		for back := l.order.Back(); back != nil; {
			prev := back.Prev()
			entry := back.Value.(*lookupLimiterEntry)
			if now.Sub(entry.lastSeen) < l.window {
				break
			}
			l.order.Remove(back)
			delete(l.entries, entry.ip)
			back = prev
		}
		l.lastSweep = now
	}

	entry, ok := l.entries[ip]
	if !ok {
		maxEntries := l.maxSize
		if maxEntries <= 0 {
			maxEntries = profileLookupMaxEntries
		}
		for len(l.entries) >= maxEntries {
			back := l.order.Back()
			if back == nil {
				break
			}
			oldest := back.Value.(*lookupLimiterEntry)
			l.order.Remove(back)
			delete(l.entries, oldest.ip)
		}
		entry = &lookupLimiterEntry{
			ip:       ip,
			lim:      rate.NewLimiter(l.limit, l.burst),
			lastSeen: now,
		}
		entry.elem = l.order.PushFront(entry)
		l.entries[ip] = entry
		return entry.lim.Allow()
	}
	entry.lastSeen = now
	l.order.MoveToFront(entry.elem)
	return entry.lim.Allow()
}

func (h *Handler) allowProfileLookup(w http.ResponseWriter, r *http.Request) bool {
	if h.lookupLimit == nil || h.lookupLimit.allow(clientip.LimitKey(r)) {
		return true
	}
	httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
	return false
}
