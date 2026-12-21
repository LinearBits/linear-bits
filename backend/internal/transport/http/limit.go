package server

import (
	"container/list"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"golang.org/x/time/rate"
)

type ipLimiterEntry struct {
	key      string
	lim      *rate.Limiter
	lastSeen time.Time
	elem     *list.Element
}

// ipRateLimiter tracks per-IP token buckets (golang.org/x/time/rate).
type ipRateLimiter struct {
	mu      sync.Mutex
	entries map[string]*ipLimiterEntry
	// recency orders entries most recently seen first, so a full table can
	// forget its stalest key in O(1).
	recency    *list.List
	sweepTimer *time.Timer
	limit      rate.Limit
	burst      int
	window     time.Duration
	lastSweep  time.Time
	maxEntries int
	// overflowByIP, when set, takes the keys a full table has no room for in a
	// limiter keyed per client (see newClientRateLimiter).
	overflowByIP *ipRateLimiter
}

const ipLimiterMaxEntries = 16384

// Per-address budgets for the unauthenticated entry points. A classroom or an
// office shares one address, so these have to clear a room signing in at once
// while staying far below what password spraying needs. The per-identifier
// password budget in internal/auth is what bounds guessing one account.
const (
	guestSignInsPerMinute       = 20
	credentialRequestsPerMinute = 20
)

// Read budgets: floors under the GET/HEAD buckets, whatever API_RATE_LIMIT
// says. One memory-room load is ~50 API reads (catalog, progress, reviews,
// mistakes pages, room assets), and a learner paging through a few rooms in a
// minute — or four tabs booting at once — has to stay well inside one
// session's bucket. Reads are cached, idempotent and spend no money; the abuse
// budgets that matter (writes, sign-up, sign-in, guest sessions, tokens) keep
// their own, tighter limits.
//
// A session is keyed by its cookie (readClientKey), so learners behind one
// NAT each spend their own budget; the per-address ceiling only bounds a
// client minting fresh cookies to multiply it.
const (
	readsPerSessionPerMinuteFloor = 600
	readsPerAddressPerMinuteFloor = 6000
)

func newIPRateLimiter(max int, window time.Duration) *ipRateLimiter {
	if max < 1 {
		max = 1
	}
	limit := rate.Every(window / time.Duration(max))
	return &ipRateLimiter{
		entries:    make(map[string]*ipLimiterEntry),
		recency:    list.New(),
		limit:      limit,
		burst:      max,
		window:     window,
		maxEntries: ipLimiterMaxEntries,
	}
}

// newClientRateLimiter is for budgets keyed on one client of an address
// (readClientKey). Those keys are minted by whoever holds a cookie jar, so a
// handful of addresses sending a fresh cookie per request fill the table in
// under a minute. With the global overflow bucket every new visitor on the site
// then shared one budget that the flood itself kept empty, and every read 429ed.
// Overflow here is per address instead: the flood only exhausts its own.
func newClientRateLimiter(max int, window time.Duration) *ipRateLimiter {
	l := newIPRateLimiter(max, window)
	l.overflowByIP = newIPRateLimiter(max, window)
	return l
}

func (l *ipRateLimiter) allow(ip string) bool {
	return l.allowKey(ip, ip)
}

// allowClient spends key's budget; ip picks the overflow bucket when the
// per-client table is full.
func (l *ipRateLimiter) allowClient(ip, key string) bool {
	return l.allowKey(key, ip)
}

func (l *ipRateLimiter) allowKey(key, ip string) bool {
	now := time.Now()

	l.mu.Lock()

	if now.Sub(l.lastSweep) >= l.window {
		l.sweepLocked(now)
		l.lastSweep = now
	}

	entry, ok := l.entries[key]
	if !ok {
		// Source IPs are attacker-controlled, so the table is capped. A full
		// table forgets the key seen least recently. Unseen addresses used to
		// share one overflow bucket instead: a flood from enough addresses (one
		// IPv6 /48 is 65,536 /64 keys) kept the table full and that bucket
		// empty, and every new visitor was refused sitewide. Evicting a key
		// re-grants it a full budget, but pushing one out costs maxEntries
		// fresher keys, each spending a budget of its own.
		if len(l.entries) >= l.maxEntries {
			if l.overflowByIP != nil {
				l.mu.Unlock()
				return l.overflowByIP.allow(ip)
			}
			if oldest := l.recency.Back(); oldest != nil {
				l.removeLocked(oldest.Value.(*ipLimiterEntry))
			}
		}
		entry = &ipLimiterEntry{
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
	l.mu.Unlock()

	return entry.lim.Allow()
}

func (l *ipRateLimiter) sweepIdle() {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	l.sweepLocked(now)
	l.lastSweep = now
	if len(l.entries) == 0 {
		l.sweepTimer = nil
		return
	}
	l.sweepTimer = time.AfterFunc(l.window, l.sweepIdle)
}

// sweepLocked removes IPs idle longer than the limiter window. Because recency
// is ordered newest-first, walking from Back stops at the first fresh entry.
func (l *ipRateLimiter) sweepLocked(now time.Time) {
	for elem := l.recency.Back(); elem != nil; {
		prev := elem.Prev()
		entry := elem.Value.(*ipLimiterEntry)
		if now.Sub(entry.lastSeen) < l.window {
			break
		}
		l.removeLocked(entry)
		elem = prev
	}
}

func (l *ipRateLimiter) removeLocked(entry *ipLimiterEntry) {
	l.recency.Remove(entry.elem)
	delete(l.entries, entry.key)
}

// Stop cancels any pending idle-sweep timer for clean teardown.
func (l *ipRateLimiter) Stop() {
	if l == nil {
		return
	}
	l.mu.Lock()
	if l.sweepTimer != nil {
		l.sweepTimer.Stop()
		l.sweepTimer = nil
	}
	l.mu.Unlock()
}

// clientIP keys the limiter. Behind Railway's edge every request arrives from
// the same RemoteAddr, so without the trusted-proxy header the whole internet
// shares one bucket. IPv6 callers are keyed by their /64 (clientip.LimitKey).
func clientIP(r *http.Request) string {
	return clientip.LimitKey(r)
}

// readClientKey keeps authenticated learners behind one NAT from spending each
// other's ordinary-read budget. The raw session capability is never retained;
// a wider per-IP bucket still caps clients that rotate arbitrary cookie values.
// bearerClientKey keys a budget by the request's bearer token (hashed, so the
// limiter never holds a credential); a request without one shares its
// address's anonymous bucket.
func bearerClientKey(r *http.Request, ip string) string {
	parts := strings.Fields(r.Header.Get("Authorization"))
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || parts[1] == "" {
		return ip + "\x00anonymous"
	}
	sum := sha256.Sum256([]byte(parts[1]))
	return "bearer\x00" + hex.EncodeToString(sum[:16])
}

func readClientKey(r *http.Request) string {
	return sessionClientKey(r, clientIP(r))
}

// sessionClientKey is readClientKey for a caller that already resolved ip.
func sessionClientKey(r *http.Request, ip string) string {
	cookie, err := r.Cookie(auth.SessionCookieName)
	if err != nil || cookie.Value == "" {
		return ip + "\x00anonymous"
	}
	sum := sha256.Sum256([]byte(cookie.Value))
	var hexBuf [32]byte
	hex.Encode(hexBuf[:], sum[:16])
	var b strings.Builder
	b.Grow(len(ip) + 1 + len(hexBuf))
	b.WriteString(ip)
	b.WriteByte(0)
	b.Write(hexBuf[:])
	return b.String()
}

func rateLimit(next http.HandlerFunc, limiter *ipRateLimiter) http.HandlerFunc {
	return rateLimitWithResolver(next, limiter, clientip.ResolverFromEnv())
}

func rateLimitWithResolver(next http.HandlerFunc, limiter *ipRateLimiter, ipResolver clientip.Resolver) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if limiter != nil && !limiter.allow(ipResolver.LimitKey(r)) {
			writeRateLimitExceeded(w, limiter)
			return
		}
		next(w, r)
	}
}

func writeRateLimitExceeded(w http.ResponseWriter, limiter *ipRateLimiter) {
	retryAfter := limiter.window / time.Duration(limiter.burst)
	seconds := int((retryAfter + time.Second - 1) / time.Second)
	if seconds < 1 {
		seconds = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(seconds))
	httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
}
