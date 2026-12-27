package server

import (
	"context"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"golang.org/x/sync/singleflight"
)

const (
	// Probes run every few seconds; one round-trip per window is plenty and
	// keeps a flood of probes off the pool.
	dbProbeInterval = 2 * time.Second
	dbProbeTimeout  = 2 * time.Second
)

type healthCapability interface {
	Enabled() bool
}

// healthProbesPerMinute is the per-address budget /healthz and /readyz share.
// Railway's deploy check and uptime monitors poll a few times a minute from
// their own addresses; an unlimited public probe was free load for a flood.
const healthProbesPerMinute = 120

// readinessDetailLookupsPerMinute bounds how often one address can make
// /readyz resolve a session cookie to decide who sees the detail. The release
// gate polls every 5 s with an admin cookie; a flood of random cookies used to
// cost a session and profile read each, unlimited. Past it the caller gets
// the public body, never a 429, so the status code stays readable.
const readinessDetailLookupsPerMinute = 20

// healthRateLimit applies limiter to every caller except one on this machine
// (local runs, a shell in the container, the regression and stress scripts).
func healthRateLimit(next http.HandlerFunc, limiter *ipRateLimiter) http.HandlerFunc {
	limited := rateLimit(next, limiter)
	return func(w http.ResponseWriter, r *http.Request) {
		if loopbackReadinessCaller(r) {
			next(w, r)
			return
		}
		limited(w, r)
	}
}

// healthProbeMethod reports whether r may probe /healthz or /readyz. HEAD is
// what several uptime monitors send by default; net/http drops its body.
func healthProbeMethod(r *http.Request) bool {
	return r.Method == http.MethodGet || r.Method == http.MethodHead
}

func healthHandler(h *hub.Hub, api healthCapability) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !healthProbeMethod(r) {
			httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		body := map[string]any{"status": "ok", "ok": true}
		// The live room count is load telemetry; like /readyz's detail it is
		// only for a caller on this machine (local runs, the stress probe).
		if loopbackReadinessCaller(r) {
			rooms := 0
			if h != nil {
				rooms = h.RoomCount()
			}
			body["rooms"] = rooms
		}
		if api != nil && api.Enabled() {
			body["arcade"] = true
		}
		httputil.WriteJSON(w, http.StatusOK, body)
	}
}

func readinessHandler(h *hub.Hub, api *app.Service) http.HandlerFunc {
	probe := newDBProbe(api)
	verdicts := &readinessVerdictLog{}
	detailLookups := newIPRateLimiter(readinessDetailLookupsPerMinute, time.Minute)
	return func(w http.ResponseWriter, r *http.Request) {
		if !healthProbeMethod(r) {
			httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		body := map[string]any{
			"status": "ready", "ok": true,
			"release": map[string]any{"buildSha": app.ReleaseBuildSHA()},
		}
		// respond keeps the status code for everyone (Railway's health check and
		// the hub's /api/readyz proxy read only that) and the detail for callers
		// allowed to see it.
		respond := func(status int) {
			if !readinessDetailAllowed(r, api, detailLookups) {
				body = map[string]any{"status": body["status"], "ok": body["ok"]}
			} else if api != nil && api.Enabled() {
				modules, erpStatus := probe.detail(r.Context())
				body["extensionModules"] = modules
				if erpStatus != nil {
					body["erp"] = erpStatus
				}
			}
			w.Header().Set("Cache-Control", "no-store")
			httputil.WriteJSON(w, status, body)
		}
		if api == nil || !api.Enabled() {
			if !config.IsDevelopment() || config.IsProduction() {
				body["status"] = "not_ready"
				body["ok"] = false
				body["database"] = "unavailable"
				body["lifecycleError"] = "database lifecycle inspection unavailable"
				respond(http.StatusServiceUnavailable)
				return
			}
			respond(http.StatusOK)
			return
		}
		body["arcade"] = true
		if h != nil {
			body["rooms"] = h.RoomCount()
		}
		lifecycle, err := probe.check()
		verdicts.record(readinessVerdict(lifecycle, err))
		body["release"] = map[string]any{"buildSha": lifecycle.BuildSHA}
		body["migration"] = map[string]any{
			"appliedMax":       lifecycle.Migration.AppliedVersion,
			"databaseMax":      lifecycle.Migration.DatabaseVersion,
			"requiredMax":      lifecycle.Migration.LatestVersion,
			"appliedCount":     lifecycle.Migration.AppliedCount,
			"requiredCount":    lifecycle.Migration.TotalCount,
			"checksumTracking": lifecycle.Migration.ChecksumTracking,
			"pending":          lifecycle.Migration.Pending,
			"drifted":          lifecycle.Migration.Drifted,
			"unverified":       lifecycle.Migration.Unverified,
			"unexpected":       lifecycle.Migration.Unexpected,
			"current":          lifecycle.MigrationOK,
		}
		body["requiredSeeds"] = lifecycle.RequiredSeeds
		body["freePractice"] = lifecycle.FreePractice
		body["freePracticeReferenceRequired"] = lifecycle.FreePracticeReferenceRequired
		if err != nil {
			body["status"] = "not_ready"
			body["ok"] = false
			body["database"] = "unreachable"
			body["lifecycleError"] = "database lifecycle inspection failed"
			respond(http.StatusServiceUnavailable)
			return
		}
		body["database"] = "ok"
		if !lifecycle.Current {
			body["status"] = "not_ready"
			body["ok"] = false
			respond(http.StatusServiceUnavailable)
			return
		}
		respond(http.StatusOK)
	}
}

// readinessDetailAllowed reports whether the caller may read what /readyz
// knows beyond its status: the build SHA, the migration ledger, the seed
// checksums and the free-practice report. That is a map of exactly what is
// deployed, so the public answer (Railway's health check, uptime monitors, the
// hub's /api/readyz proxy) is only {status, ok} under the same status code.
// The detail goes to a caller on this machine — a loopback socket with no proxy
// headers, which is how local runs and a shell inside the container reach it —
// or to a signed-in admin through the ordinary session cookie.
func readinessDetailAllowed(r *http.Request, api *app.Service, lookups *ipRateLimiter) bool {
	if loopbackReadinessCaller(r) {
		return true
	}
	// Only a request that carries a session can be an admin; a monitor polling
	// without one never costs a session or profile lookup.
	if _, err := r.Cookie(auth.SessionCookieName); err != nil {
		return false
	}
	if !lookups.allow(clientIP(r)) {
		return false
	}
	return readinessAdmin(r, api)
}

// readinessAdmin resolves the session cookie and reports whether it names an
// admin. A variable so a test can count lookups without a database.
var readinessAdmin = func(r *http.Request, api *app.Service) bool {
	if api == nil || !api.Enabled() {
		return false
	}
	allowed := false
	api.SessionContextMiddleware(http.HandlerFunc(func(_ http.ResponseWriter, sr *http.Request) {
		p, code, _ := api.ProfileFromRequest(sr.Context(), sr)
		allowed = code == 0 && p != nil && !p.IsAnonymous && p.ResolvedAdminRole() != ""
	})).ServeHTTP(readinessDiscardWriter{header: http.Header{}}, r)
	return allowed
}

// loopbackReadinessCaller is a request whose socket peer is this machine and
// that no proxy forwarded: a proxy on the same host would otherwise lend every
// public caller a loopback address.
func loopbackReadinessCaller(r *http.Request) bool {
	for _, header := range []string{"X-Forwarded-For", "Forwarded", "X-Real-Ip", "Cf-Connecting-Ip"} {
		if r.Header.Get(header) != "" {
			return false
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(strings.TrimSpace(host))
	return ip != nil && ip.IsLoopback()
}

// readinessDiscardWriter swallows what the session middleware might write (a
// session-store error) while readiness only asks who the caller is.
type readinessDiscardWriter struct{ header http.Header }

func (d readinessDiscardWriter) Header() http.Header         { return d.header }
func (d readinessDiscardWriter) Write(b []byte) (int, error) { return len(b), nil }
func (d readinessDiscardWriter) WriteHeader(int)             {}

// dbProbe pings Postgres at most once per dbProbeInterval and serves the cached
// verdict in between, so a chatty liveness probe cannot become load.
type dbProbe struct {
	ping          func(context.Context) error
	lifecycle     func(context.Context) (app.ReadinessLifecycle, error)
	inspectDetail func(context.Context) (any, any)
	// refresh runs one probe at a time; the mutex guards only the cached
	// verdict, never the round trips, so a slow database cannot queue every
	// concurrent health check behind one caller.
	refresh    singleflight.Group
	detailSF   singleflight.Group
	mu         sync.Mutex
	refreshing bool
	at         time.Time
	state      app.ReadinessLifecycle
	err        error
	// currentAt is when the full lifecycle inspection last came back Current.
	// Within lifecycleCurrentTTL of it only the ping re-runs: the inspection
	// re-hashes the embedded migrations and seeds and runs ~10 queries.
	currentAt time.Time
	detailAt  time.Time
	modules   any
	erpStatus any
}

// lifecycleCurrentTTL bounds how long a Current lifecycle verdict is reused.
// A not-Current verdict is never reused beyond dbProbeInterval, so a deploy
// still flips to ready as soon as it is.
const lifecycleCurrentTTL = time.Minute

// readinessDetailTTL bounds how long /readyz reuses extension module and ERP
// status snapshots (which otherwise inspect migrations on disk and run SQL).
const readinessDetailTTL = 30 * time.Second

// Lifecycle validation performs several queries after the connectivity ping.
const lifecycleProbeTimeout = 10 * time.Second

func newDBProbe(api *app.Service) *dbProbe {
	var detailFn func(context.Context) (any, any)
	if api != nil {
		detailFn = func(ctx context.Context) (any, any) {
			mods := api.InspectModules(ctx)
			erpSt := api.InspectERP(ctx)
			if erpSt == nil {
				return mods, nil
			}
			return mods, erpSt
		}
	}
	return &dbProbe{
		ping:          api.PingDatabase,
		lifecycle:     api.ReadinessLifecycle,
		inspectDetail: detailFn,
	}
}

func (p *dbProbe) detail(ctx context.Context) (any, any) {
	if p == nil || p.inspectDetail == nil {
		return nil, nil
	}
	p.mu.Lock()
	if !p.detailAt.IsZero() && time.Since(p.detailAt) < readinessDetailTTL {
		mods, erpSt := p.modules, p.erpStatus
		p.mu.Unlock()
		return mods, erpSt
	}
	p.mu.Unlock()

	type detailSnapshot struct {
		modules   any
		erpStatus any
	}
	loaded, _, _ := p.detailSF.Do("detail", func() (any, error) {
		p.mu.Lock()
		if !p.detailAt.IsZero() && time.Since(p.detailAt) < readinessDetailTTL {
			snap := detailSnapshot{modules: p.modules, erpStatus: p.erpStatus}
			p.mu.Unlock()
			return snap, nil
		}
		p.mu.Unlock()

		probeCtx, cancel := context.WithTimeout(context.Background(), lifecycleProbeTimeout)
		defer cancel()
		mods, erpSt := p.inspectDetail(probeCtx)

		p.mu.Lock()
		p.modules = mods
		p.erpStatus = erpSt
		p.detailAt = time.Now()
		p.mu.Unlock()
		return detailSnapshot{modules: mods, erpStatus: erpSt}, nil
	})
	_ = ctx
	snap := loaded.(detailSnapshot)
	return snap.modules, snap.erpStatus
}

// check probes on a server-lifetime background context, never the caller's
// request context: a client that disconnects mid-request (or a healthcheck
// client that times out first) must not be able to cancel the DB ping and
// have that cancellation cached as a false "not ready" verdict for every
// other caller during dbProbeInterval. While a refresh is in flight, callers
// get the previous verdict; only the very first probe waits for one.
func (p *dbProbe) check() (app.ReadinessLifecycle, error) {
	p.mu.Lock()
	served := !p.at.IsZero() && (p.refreshing || time.Since(p.at) < dbProbeInterval)
	state, err := p.state, p.err
	p.mu.Unlock()
	if served {
		return state, err
	}
	_, _, _ = p.refresh.Do("probe", func() (any, error) {
		p.probe()
		return nil, nil
	})
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.state, p.err
}

func (p *dbProbe) probe() {
	p.mu.Lock()
	if !p.at.IsZero() && time.Since(p.at) < dbProbeInterval {
		p.mu.Unlock()
		return
	}
	p.refreshing = true
	state, err, currentAt := p.state, p.err, p.currentAt
	reuse := err == nil && state.Current && !currentAt.IsZero() &&
		time.Since(currentAt) < lifecycleCurrentTTL
	p.mu.Unlock()

	pingCtx, cancel := context.WithTimeout(context.Background(), dbProbeTimeout)
	defer cancel()
	if pingErr := p.ping(pingCtx); pingErr != nil {
		state = app.ReadinessLifecycle{BuildSHA: app.ReleaseBuildSHA()}
		err = pingErr
		currentAt = time.Time{}
	} else if !reuse {
		lifecycleCtx, lifecycleCancel := context.WithTimeout(context.Background(), lifecycleProbeTimeout)
		defer lifecycleCancel()
		state, err = p.lifecycle(lifecycleCtx)
		currentAt = time.Time{}
		if err == nil && state.Current {
			currentAt = time.Now()
		}
	}

	p.mu.Lock()
	p.state, p.err, p.currentAt = state, err, currentAt
	p.at = time.Now()
	p.refreshing = false
	p.mu.Unlock()
}
