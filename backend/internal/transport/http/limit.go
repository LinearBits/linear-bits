package server

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/ratelimit"
)

// ipRateLimiter tracks bounded per-IP token buckets backed by shared/ratelimit
// with zero background pruner goroutines.
type ipRateLimiter struct {
	inner        *ratelimit.Keyed
	burst        int
	window       time.Duration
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
	return newIPRateLimiterWithMax(max, window, ipLimiterMaxEntries)
}

func newIPRateLimiterWithMax(max int, window time.Duration, maxEntries int) *ipRateLimiter {
	if max < 1 {
		max = 1
	}
	if window <= 0 {
		window = time.Minute
	}
	return &ipRateLimiter{
		inner:  ratelimit.NewKeyedWithMaxEntries(max, window, maxEntries),
		burst:  max,
		window: window,
	}
}

// newClientRateLimiter is for budgets keyed on one client of an address
// (readClientKey). Those keys are minted by whoever holds a cookie jar, so a
// handful of addresses sending a fresh cookie per request fill the table in
// under a minute. Overflow here is per address instead: the flood only
// exhausts its own.
func newClientRateLimiter(max int, window time.Duration) *ipRateLimiter {
	l := newIPRateLimiter(max, window)
	l.overflowByIP = newIPRateLimiter(max, window)
	return l
}

func newClientRateLimiterWithMax(max int, window time.Duration, maxEntries int) *ipRateLimiter {
	l := newIPRateLimiterWithMax(max, window, maxEntries)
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
	if l.overflowByIP != nil {
		return l.inner.AllowOrOverflow(key, func() bool {
			return l.overflowByIP.allow(ip)
		})
	}
	return l.inner.Allow(key)
}

func (l *ipRateLimiter) len() int {
	if l == nil || l.inner == nil {
		return 0
	}
	return l.inner.Len()
}

// Stop is a no-op retained for caller compatibility; shared/ratelimit uses no
// background timer goroutines.
func (l *ipRateLimiter) Stop() {}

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
