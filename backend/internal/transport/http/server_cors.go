package server

import (
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// corsJSON wraps a handler so the static frontend (a different origin) can call
// it, and answers CORS preflight requests. When requireOrigin is true, a
// request with no Origin header at all is rejected as soon as ALLOWED_ORIGINS
// is configured — mirroring wsHandler's wsOriginAllowed check — instead of
// silently bypassing the allowlist the way a bare `origin != ""` guard would.
// Pass false for endpoints (like health probes) that must stay reachable by
// non-browser clients that never send Origin.
func corsJSON(next http.HandlerFunc, allowed []string, limiter *ipRateLimiter, requireOrigin bool) http.HandlerFunc {
	return corsJSONFor(next, allowed, limiter, requireOrigin, config.IsProduction())
}

func corsJSONFor(next http.HandlerFunc, allowed []string, limiter *ipRateLimiter, requireOrigin, isProd bool) http.HandlerFunc {
	return corsJSONWithResolver(next, allowed, limiter, requireOrigin, isProd, clientip.ResolverFromEnv())
}

func corsJSONWithResolver(next http.HandlerFunc, allowed []string, limiter *ipRateLimiter, requireOrigin, isProd bool, ipResolver clientip.Resolver) http.HandlerFunc {
	handler := next
	if limiter != nil {
		handler = rateLimitWithResolver(next, limiter, ipResolver)
	}
	return func(w http.ResponseWriter, r *http.Request) {
		origins := r.Header.Values("Origin")
		if len(origins) > 1 {
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		origin := ""
		if len(origins) == 1 {
			origin = origins[0]
		}
		if (requireOrigin || origin != "") && !originAllowedFor(origin, allowed, isProd) {
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		setCORSFor(w, origin, allowed, isProd)
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		handler(w, r)
	}
}

// matchSubmitsPerMinute is how many match results one session may post a
// minute. A finished match is one submit per player, and the quickest game in the
// catalog takes several seconds, so no person plays past this.
const matchSubmitsPerMinute = 12

// corsPreflightMaxAge is how long, in seconds, a browser may reuse an /api
// preflight answer. Chrome caps it at 7200; without it Chrome re-sent the
// OPTIONS every 5 seconds.
const corsPreflightMaxAge = "600"

// referralVisitsPerMinute is the per-address budget for POST
// /api/referrals/visit. A shared NAT opening a few share links stays well
// inside it; the handler also stores at most one visit per code, visitor and day.
const referralVisitsPerMinute = 30

// apiBudgetRule routes one kind of /api request to its own rate budget. A
// rule matches on method ("" for any) and either an exact path or match. A
// nil primary keeps the general budget; secondary replaces the per-session one.
type apiBudgetRule struct {
	method    string
	path      string
	match     func(path string) bool
	primary   *ipRateLimiter
	secondary *ipRateLimiter
}

func (b apiBudgetRule) applies(r *http.Request) bool {
	if b.method != "" && r.Method != b.method {
		return false
	}
	if b.match != nil {
		return b.match(r.URL.Path)
	}
	return r.URL.Path == b.path
}

func (b apiBudgetRule) pick(general *ipRateLimiter) (primary, secondary *ipRateLimiter) {
	primary = b.primary
	if primary == nil {
		primary = general
	}
	return primary, b.secondary
}

func isReminderUnsubscribeRoute(path string) bool {
	switch path {
	case "/api/learning-reminders/unsubscribe", "/api/learning-drip/unsubscribe", "/api/learning-email/unsubscribe":
		return true
	default:
		return false
	}
}

func isTokenRoute(path string) bool {
	return strings.HasPrefix(path, "/api/interviews/token/") ||
		strings.HasPrefix(path, "/api/calendly/book/") ||
		strings.HasPrefix(path, "/api/calendly/manage/") ||
		// Gift invitations: the unauthenticated lookup keyed by its token, and the
		// signed-in redeem that carries the same token in its body.
		path == "/api/comps/preview" || path == "/api/comps/redeem" ||
		// Promo-code preview: public, and each call is a guess at a code.
		strings.HasPrefix(path, "/api/billing/promo-codes/") ||
		// Company invitation token endpoints.
		path == "/api/enterprise/invitations/preview" || path == "/api/enterprise/invitations/accept" ||
		isReminderUnsubscribeRoute(path)
}

func isOrbitCommentRoute(path string) bool {
	return strings.HasPrefix(path, "/api/orbit/") && strings.HasSuffix(path, "/comments")
}

// corsAPI wraps the /api subtree so the static frontend can call arcade endpoints.
// A general API rate limit applies to all routes; guest token lookups get a
// stricter per-IP budget to slow enumeration.
func corsAPI(allowed []string, next http.Handler, apiLimitRate, tokenLimitRate int) http.Handler {
	return corsAPIWithConfig(allowed, next, apiLimitRate, tokenLimitRate, config.IsProduction(), clientip.ResolverFromEnv())
}

func corsAPIWithConfig(allowed []string, next http.Handler, apiLimitRate, tokenLimitRate int, isProd bool, ipResolver clientip.Resolver) http.Handler {
	// Writes are budgeted like reads: each session spends its own general
	// allowance and a wider per-IP ceiling bounds cookie rotation. One per-IP
	// bucket for every write left a classroom behind one NAT sharing 120 a
	// minute, so autosaves 429ed mid-lesson. A request without a session keys
	// as the address's single anonymous client, the old per-IP budget.
	writeIPLimit := newIPRateLimiter(apiLimitRate*10, time.Minute)
	writeClientLimit := newClientRateLimiter(apiLimitRate, time.Minute)
	// A page boot performs several cheap reads (session, provider, site config,
	// and content catalogs). Give each session its own ordinary-read budget and
	// retain a wider per-IP ceiling, so classrooms do not lock one another out
	// and arbitrary cookie rotation still cannot bypass a bounded NAT budget.
	// The read budgets never drop below the floors in limit.go: API_RATE_LIMIT
	// tunes write abuse, and lowering it must not make a room load 429.
	readIPLimit := newIPRateLimiter(max(apiLimitRate*50, readsPerAddressPerMinuteFloor), time.Minute)
	readClientLimit := newClientRateLimiter(max(apiLimitRate*5, readsPerSessionPerMinuteFloor), time.Minute)
	tokenLimit := newIPRateLimiter(tokenLimitRate, time.Minute)
	// Contact form and feedback capture are public and spam-prone — tighter than
	// the general API budget (G012).
	contactLimit := newIPRateLimiter(5, time.Minute)
	// Guest sign-in creates a profile row per call with no credential of any kind,
	// so on the general API budget one IP could mint 120 accounts a minute.
	// These buckets are process-local (pad has no Redis); auth.PerReplicaLimit
	// keeps more than one replica from multiplying the budget across the fleet.
	guestLimit := newIPRateLimiter(auth.PerReplicaLimit(guestSignInsPerMinute), time.Minute)
	// Signup and login sat on the general 120/minute budget, which made both
	// password spraying and email enumeration cheap: signup necessarily answers
	// differently for a taken address (it logs you straight in on success, so the
	// two cases cannot be made identical without moving to email confirmation),
	// leaving cost as the control. Forgot-password/reset already self-limit.
	credentialLimit := newIPRateLimiter(auth.PerReplicaLimit(credentialRequestsPerMinute), time.Minute)
	// Crash beacons are unauthenticated and fire from a page that is by
	// definition misbehaving — one render loop can emit hundreds a second. The
	// client caps itself at 12 per session; 20/minute per IP is generous for a
	// shared NAT while keeping the endpoint useless as a write amplifier.
	clientErrorLimit := newIPRateLimiter(20, time.Minute)
	// Orbit comments are account-gated and budgeted per author in the handler,
	// but the budget is counted after the row lookup; a per-IP ceiling keeps a
	// script with many accounts from turning the thread into a write amplifier.
	orbitCommentLimit := newIPRateLimiter(20, time.Minute)
	// Referral link visits are public writes fired once per landing. A real
	// visitor sends one; the bucket keeps a script from inflating a member's
	// visit count or the table, and spending it never touches the app budget.
	referralVisitLimit := newIPRateLimiter(referralVisitsPerMinute, time.Minute)
	// Match results are self-reported and a win awards XP, so on the general
	// budget one signed-in session could post 120 wins a minute. The budget is
	// counted per session (keyed like the read budget) rather than per address,
	// so a classroom behind one NAT shares nothing.
	matchSessionLimit := newClientRateLimiter(matchSubmitsPerMinute, time.Minute)
	// Stripe webhooks skip Origin checks but must still be rate-limited — invalid
	// signatures still burn CPU in ConstructEvent.
	webhookLimit := newIPRateLimiter(auth.PerReplicaLimit(120), time.Minute)
	// Connected assistants call /api/mcp from shared hosted egress, so on the
	// webhook bucket every user behind one assistant would share 120 calls a
	// minute. Each access token gets that budget instead; the wider address
	// ceiling only bounds a flood of made-up tokens.
	mcpTokenLimit := newClientRateLimiter(auth.PerReplicaLimit(120), time.Minute)
	mcpAddressLimit := newIPRateLimiter(auth.PerReplicaLimit(3000), time.Minute)
	// The embedded collab relay re-checks every live document group from
	// loopback, in a burst, once a minute. On the webhook bucket anything past
	// its ceiling was answered 429 and the relay closed those peers. The route
	// is authenticated by a shared secret, so the bucket only has to bound a
	// flood of bad secrets.
	collabAuthzLimit := newIPRateLimiter(6000, time.Minute)
	// Route-specific budgets, first match wins. A route not listed spends the
	// general API budget: a wider per-IP plus a per-session bucket, one pair for
	// reads and one for writes.
	budgets := []apiBudgetRule{
		// Unauthenticated and keyed by a secret in the URL: the tighter budget
		// is what makes token guessing expensive.
		{match: isTokenRoute, primary: tokenLimit},
		{method: http.MethodPost, path: "/api/company/contact", primary: contactLimit},
		{method: http.MethodPost, path: "/api/feedback", primary: contactLimit},
		{method: http.MethodPost, path: "/api/auth/guest", primary: guestLimit},
		{method: http.MethodPost, path: "/api/client-errors", primary: clientErrorLimit},
		{method: http.MethodPost, path: "/api/referrals/visit", primary: referralVisitLimit},
		{method: http.MethodPost, match: isOrbitCommentRoute, primary: orbitCommentLimit},
		// Keeps the general per-IP ceiling; a tighter per-session budget.
		{method: http.MethodPost, path: "/api/matches", secondary: matchSessionLimit},
		{method: http.MethodPost, path: "/api/auth/signup", primary: credentialLimit},
		{method: http.MethodPost, path: "/api/auth/login", primary: credentialLimit},
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origins := r.Header.Values("Origin")
		if len(origins) > 1 {
			w.Header().Add("Vary", "Origin")
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		origin := ""
		if len(origins) == 1 {
			origin = origins[0]
		}
		mcp := r.URL.Path == "/api/mcp"
		mcpDiscovery := isMCPDiscoveryPath(r.URL.Path)
		mcpOAuthPublic := isMCPOAuthPublicPath(r.URL.Path)
		mcpOpenCORS := mcp || mcpDiscovery || mcpOAuthPublic
		if mcpOpenCORS && !mcpOriginAllowed(r) {
			w.Header().Add("Vary", "Origin")
			httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
			return
		}
		// Auth responses include profiles, session state, and one-time flow data;
		// never let a browser or intermediary reuse them across identities.
		if strings.HasPrefix(r.URL.Path, "/api/auth/") {
			w.Header().Set("Cache-Control", "no-store")
		}
		// Set CORS before every exit path so an allowed browser origin can read a
		// 429/other middleware error instead of receiving an opaque network error.
		if mcpOpenCORS {
			// Bearer-only / public discovery endpoints never emit Allow-Credentials
			// so browsers never attach cookies across origins.
			if mcp && origin != "" {
				w.Header().Add("Vary", "Origin")
				w.Header().Set("Access-Control-Allow-Origin", origin)
			} else {
				w.Header().Set("Access-Control-Allow-Origin", "*")
			}
		} else {
			setCORSFor(w, origin, allowed, isProd)
		}
		// Server-to-server posts authenticate with a shared secret, not a browser
		// cookie, so they skip the Origin allowlist. The collab relay calls
		// /api/collab/authz from loopback and may present no allowlisted Origin.
		extension := extensionBearerRequest(r)
		skipOrigin := skipsBrowserOrigin(r.URL.Path) || extension
		// The unsubscribe confirmation form is rendered BY this API and posts back
		// to itself, so its Origin is the API host — which is not in
		// ALLOWED_ORIGINS (that lists the frontend), and the POST would 403 on the
		// only page a reminder email links to. The allowlist is not what protects
		// this route: it carries no cookie authority and acts solely on the bearer
		// token from the emailed link, so it is exempted from the Origin check but
		// still rate limited below.
		isReminderUnsubscribe := isReminderUnsubscribeRoute(r.URL.Path)
		// Secret-authenticated posts (Stripe webhook, collab authz) never need a
		// browser Origin. Same-origin GETs from the SPA proxy also omit Origin
		// — see apiOriginAllowed.
		if !mcpOpenCORS && !skipOrigin && !isReminderUnsubscribe && !extensionCodeExchange(r) {
			if !apiOriginAllowedFor(r.Method, origin, allowed, isProd) {
				httputil.WriteErr(w, http.StatusForbidden, "origin not allowed")
				return
			}
		}
		if mcp {
			w.Header().Set("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id")
			w.Header().Set("Access-Control-Expose-Headers", "WWW-Authenticate, Retry-After, X-Request-ID, Mcp-Session-Id")
		} else if mcpDiscovery || mcpOAuthPublic {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, MCP-Protocol-Version")
			w.Header().Set("Access-Control-Expose-Headers", "WWW-Authenticate, Retry-After, X-Request-ID")
		} else {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			headers := "Authorization, Content-Type, Idempotency-Key, If-Match, X-Analytics-Consent, X-LinearBits-Studio-Account"
			if r.URL.Path == "/api/jobs/private-workspace/follow-ups" || r.URL.Path == "/api/jobs/private-workspace/reminders" {
				headers += ", X-Jobs-Profile"
			}
			w.Header().Set("Access-Control-Allow-Headers", headers)
		}
		// A preflight reaches no handler and costs nothing, so it spends no
		// budget; Max-Age lets the browser skip it on the writes that follow.
		// Each cross-origin JSON write used to cost two tokens of the bucket.
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Max-Age", corsPreflightMaxAge)
			w.WriteHeader(http.StatusNoContent)
			return
		}
		limiter, secondaryLimiter := writeIPLimit, writeClientLimit
		if r.Method == http.MethodGet || r.Method == http.MethodHead {
			limiter, secondaryLimiter = readIPLimit, readClientLimit
		}
		for _, rule := range budgets {
			if rule.applies(r) {
				limiter, secondaryLimiter = rule.pick(limiter)
				break
			}
		}
		// Resolved once via snapshotted config: avoids repeated proxy/env reads.
		ip := ipResolver.LimitKey(r)
		if skipOrigin && r.URL.Path == "/api/collab/authz" {
			if !collabAuthzLimit.allow(ip) {
				writeRateLimitExceeded(w, collabAuthzLimit)
				return
			}
		} else if mcp {
			if !mcpAddressLimit.allow(ip) {
				writeRateLimitExceeded(w, mcpAddressLimit)
				return
			}
			if !mcpTokenLimit.allowClient(ip, bearerClientKey(r, ip)) {
				writeRateLimitExceeded(w, mcpTokenLimit)
				return
			}
		} else if skipOrigin && !extension {
			if webhookLimit != nil && !webhookLimit.allow(ip) {
				writeRateLimitExceeded(w, webhookLimit)
				return
			}
		} else if secondaryLimiter != nil && !secondaryLimiter.allowClient(ip, apiClientKey(r, ip, extension)) {
			// The session's own budget goes first, so a session that is already over
			// it is refused without draining the address ceiling its NAT neighbours
			// share.
			writeRateLimitExceeded(w, secondaryLimiter)
			return
		} else if limiter != nil && !limiter.allow(ip) {
			writeRateLimitExceeded(w, limiter)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// apiClientKey names whose budget an /api request spends: its session's, or,
// for a Job Companion call, its extension token's. Extension calls skip the
// Origin gate as webhooks do, but they are a person's own traffic, not a
// server's, and must not share one bucket per address.
func apiClientKey(r *http.Request, ip string, extension bool) string {
	if extension {
		return bearerClientKey(r, ip)
	}
	return sessionClientKey(r, ip)
}
