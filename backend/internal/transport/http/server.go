// Package server wires the HTTP routes for the game backend onto a hub. It is
// split out from main so the full request path (handshake, routing, relay) can
// be exercised by integration tests over a real socket.
package server

import (
	"bufio"
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"path"
	"runtime/debug"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	mediaconfig "github.com/LinearBits/linear-bits/internal/platform/media/config"
	mediahttp "github.com/LinearBits/linear-bits/internal/platform/media/http"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/logging"
)

// Handler returns the HTTP handler serving /ws, /new, health probes, /api/* and /.
func Handler(h *hub.Hub, api *app.Service, cfg config.Config) http.Handler {
	return HandlerWithMiddleware(h, api, cfg, nil)
}

// HandlerWithMiddleware builds the HTTP handler with an optional outer routing
// hook (such as the embedded collab relay) wrapped INSIDE the global logging,
// panic-recovery, observability, and security-header middlewares.
func HandlerWithMiddleware(h *hub.Hub, api *app.Service, cfg config.Config, outerWrap func(http.Handler) http.Handler) http.Handler {
	mediaCfg, mediaStore := mediahttp.NewStore()
	return HandlerWithMedia(h, api, cfg, outerWrap, mediaCfg, mediaStore)
}

// HandlerWithMedia builds the HTTP handler using a media store constructed
// before app.Open so lesson media and Jobs file storage receive it at construction.
func HandlerWithMedia(
	h *hub.Hub,
	api *app.Service,
	cfg config.Config,
	outerWrap func(http.Handler) http.Handler,
	mediaCfg mediaconfig.Config,
	mediaStore storage.Storage,
) http.Handler {
	allowed := cfg.AllowedOrigins
	isProd := cfg.Env.Production
	ipResolver := clientip.ResolverFromEnv()
	wsLimit := newIPRateLimiter(cfg.WSRateLimit, time.Minute)
	newLimit := newIPRateLimiter(cfg.NewRoomRateLimit, time.Minute)

	if api != nil && api.Enabled() && h != nil {
		api.BindRoomHub(h)
	}

	var policy routePolicy
	mux := http.NewServeMux()
	// Media stays on the outer mux: public GETs and the service-token routes
	// must not pass through the learner session wrapper.
	mediahttp.MountStore(mux, mediaCfg, mediaStore)
	var admission wsAdmission
	if api != nil {
		admission = api
	}
	ws := wsHandlerWithConfig(h, allowed, admission, isProd, ipResolver)
	if api != nil && api.Enabled() {
		// Validate method, Origin, and room code before running the session
		// lookup, and bound the session lookup itself inside wsAdmissionTimeout.
		ws = wsHandlerWithSession(h, allowed, admission, isProd, ipResolver, api.SessionContextMiddleware)
	}
	mux.HandleFunc("/ws", rateLimitWithResolver(ws, wsLimit, ipResolver))
	// /new mints a room code, so — like /ws — it requires a recognised Origin
	// whenever ALLOWED_ORIGINS is configured; a request with no Origin header at
	// all is rejected rather than silently allowed through.
	mux.HandleFunc("/new", corsJSONWithResolver(newCodeHandler(h, api), allowed, newLimit, true, isProd, ipResolver))
	// Health probes stay permissive of a missing Origin: infrastructure clients
	// are plain HTTP clients, not browsers. Liveness deliberately avoids the DB;
	// readiness reports whether Postgres-backed APIs can accept traffic.
	healthLimit := newIPRateLimiter(healthProbesPerMinute, time.Minute)
	mux.HandleFunc("/healthz", corsJSONWithResolver(healthRateLimit(healthHandler(h, api), healthLimit), allowed, nil, false, isProd, ipResolver))
	mux.HandleFunc("/readyz", corsJSONWithResolver(healthRateLimit(readinessHandler(h, api), healthLimit), allowed, nil, false, isProd, ipResolver))
	if api != nil && api.Enabled() {
		apiMux := http.NewServeMux()
		api.Register(apiMux)
		policy = newRoutePolicy(api.Routes(), api.RouteBudgets()...)
		// Share one budgeted admission pool across Pad and embedded ERP routes so
		// combined inflight concurrency never multiplies past APIMaxInflight.
		admit := policy.newAdmissionLimiter(cfg.APIMaxInflight, ipResolver)

		sessioned := api.SessionMiddleware(apiMux)
		apiHandler := policy.aiRouteTimeout(sessioned)
		apiHandler = captureAPIRoute(apiMux, apiHandler)
		apiHandler = policy.maxBytes(apiHandler)
		apiHandler = admit(apiHandler)
		apiHandler = corsAPIWithConfig(allowed, apiHandler, cfg.APIRateLimit, cfg.TokenRateLimit, isProd, ipResolver)
		apiHandler = gzipJSON(apiHandler)

		mux.Handle("/api/", apiHandler)
		// Internal service-to-service endpoints (/api/internal/v1/*) bypass
		// browser Origin/CSRF checks, learner SessionMiddleware, and browser
		// admission/webhook rate limits; every route requires a short-lived
		// HS256 serviceauth JWT and per-route issuer allowlist.
		api.MountInternalAPI(mux)
		// Mount embedded Linear ERP routes (/api/v1/*, /api/platform/*, /openapi.json,
		// /docs, /workerz, /startupz, /metrics) directly on the outer mux wrapped with Pad's
		// non-wrapping SessionContextMiddleware so ERP routes authenticate directly
		// from the Linear Pad session cookie while preserving raw WebSocket hijacking
		// on /api/v1/ws.
		erpMux := http.NewServeMux()
		api.MountERPHTTP(erpMux)
		erpSessioned := api.SessionContextMiddleware(erpMux)
		erpLimited := admit(erpSessioned)
		erpHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if observability.IsWebSocketUpgrade(r) {
				erpSessioned.ServeHTTP(w, r)
				return
			}
			erpLimited.ServeHTTP(w, r)
		})
		for _, pattern := range []string{
			"/api/v1/",
			"/api/platform/",
			"/openapi.json",
			"/docs",
			"/docs/",
			"/workerz",
			"/startupz",
			"/metrics",
		} {
			mux.Handle(pattern, erpHandler)
		}
		// Credential verification advertises its key set at a well-known path,
		// which internal/credential registers on the API mux — a mux only reached
		// for /api/ paths, so in production the endpoint fell through to
		// bannerHandler and 404'd. Route the prefix at the same handler rather
		// than re-registering it, so the pattern keeps one owner. Unmatched
		// well-known paths still 404, now from apiMux.
		mux.Handle("/.well-known/", apiHandler)
	}
	mux.HandleFunc("/", bannerHandler)

	// Crash reporting. Reads SENTRY_DSN here rather than in main so every entry
	// point that builds a Handler (including the integration tests' real socket)
	// gets the same wiring; it is a no-op without a DSN.
	observability.Init()

	// Global middlewares applied to ALL routes (WS + API + embedded relay).
	// observability sits INSIDE recoverPanic so a panic still reaches
	// recoverPanic's report, and its 5xx recorder never wraps a WebSocket upgrade.
	// The status counter sits beside it so the ops alert worker can page on a
	// 5xx burst within a minute, DSN or no DSN.
	var root http.Handler = recordRoutePattern(mux)
	if outerWrap != nil {
		root = outerWrap(root)
	}
	coreGlobal := requestLoggerWithDeferredID(api.InternalAPIEnabled(), recoverPanic(api.StatusCounter().Middleware(observability.Middleware(securityHeaders(cfg.TrustsForwardedProto(), root)))))
	untrustedReqID := logging.RequestIDMiddleware(false)(coreGlobal)
	return policy.uploadReadDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if api.InternalAPIEnabled() && isInternalAPIPath(r.URL.Path) {
			coreGlobal.ServeHTTP(w, r)
			return
		}
		untrustedReqID.ServeHTTP(w, r)
	}))
}

func isInternalAPIPath(rawPath string) bool {
	cleaned := path.Clean(rawPath)
	return rawPath == cleaned && strings.HasPrefix(rawPath, "/api/internal/v1/")
}

// recordRoutePattern hands the outer mux's matched pattern to the middlewares
// above it. The mux sets it on the request it is given, which the status and
// Sentry middlewares had already copied (WithContext), so every route outside
// /api (media, health probes, /ws) was logged and reported as "unmatched". The
// header is shared by every copy; an /api route keeps the finer pattern
// captureAPIRoute set. Deferred so a panic still carries the route.
func recordRoutePattern(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if r.Pattern != "" && r.Header.Get(observability.RoutePatternHeader) == "" {
				r.Header.Set(observability.RoutePatternHeader, r.Pattern)
			}
		}()
		mux.ServeHTTP(w, r)
	})
}

func captureAPIRoute(mux *http.ServeMux, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, pattern := mux.Handler(r)
		if pattern != "" {
			r.Header.Set(observability.RoutePatternHeader, pattern)
		}
		next.ServeHTTP(w, r)
	})
}

func bannerHandler(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/" {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	_, _ = w.Write([]byte("LinearBits game server. Connect a client to /ws?room=CODE&name=NAME\n"))
}

// isHTTPSRequest believes X-Forwarded-Proto only when trustForwardedProto
// (config.Config.TrustsForwardedProto) says a proxy we control sets it.
func isHTTPSRequest(r *http.Request, trustForwardedProto bool) bool {
	if r.TLS != nil {
		return true
	}
	if trustForwardedProto {
		return strings.EqualFold(strings.TrimSpace(r.Header.Get("X-Forwarded-Proto")), "https")
	}
	return false
}

func securityHeaders(trustForwardedProto bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if isHTTPSRequest(r, trustForwardedProto) {
			w.Header().Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func recoverPanic(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				// http.ErrAbortHandler is the sanctioned way to abort a response
				// (httputil.ReverseProxy uses it when a proxied client goes away,
				// e.g. /collab). net/http suppresses it; reporting it as a crash
				// would page on every dropped relay connection.
				if err == http.ErrAbortHandler { //nolint:errorlint // sentinel compare on a recover() value
					panic(err)
				}
				requestID := logging.RequestIDFromContext(r.Context())
				if requestID == "" {
					requestID = logging.SanitizeRequestID(w.Header().Get(logging.RequestIDHeader))
				}
				if requestID == "" && !isInternalAPIPath(r.URL.Path) {
					requestID = logging.SanitizeRequestID(r.Header.Get(logging.RequestIDHeader))
				}
				if requestID == "" {
					requestID = logging.NewRequestID()
					w.Header().Set(logging.RequestIDHeader, requestID)
				}
				logCtx := logging.WithRequestID(r.Context(), requestID)
				route := observability.RequestRoute(r)
				slog.ErrorContext(logCtx, "panic recovered", "error", err, "route", route, "request_id", requestID, "stack", string(debug.Stack()))
				// Recovering keeps the process up but also hides the crash from
				// everything except the log; report it before answering.
				observability.CapturePanic(err, map[string]string{
					"source": "panic",
					// Path only — a query string can carry a room code or token.
					"http.route":  route,
					"http.method": r.Method,
					"request_id":  requestID,
				})
				if rec, ok := w.(*logRecorder); ok && rec.status != 0 {
					// The status line is already out: a 500 now would only be
					// appended to the half-written body, which then reads as a
					// complete answer (and a cacheable one). Abort it instead.
					panic(http.ErrAbortHandler)
				}
				httputil.WriteErrForRequest(w, r.WithContext(logCtx), http.StatusInternalServerError, "internal_error", "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func isWebSocketUpgrade(r *http.Request) bool {
	return observability.IsWebSocketUpgrade(r)
}

// logRecorder captures the status line for the request log while forwarding
// http.Flusher and http.Hijacker so SSE and WebSocket upgrades continue to work.
type logRecorder struct {
	http.ResponseWriter
	status int
}

func (l *logRecorder) WriteHeader(status int) {
	if l.status == 0 {
		l.status = status
	}
	l.ResponseWriter.WriteHeader(status)
}

func (l *logRecorder) Write(b []byte) (int, error) {
	if l.status == 0 {
		l.status = http.StatusOK
	}
	return l.ResponseWriter.Write(b)
}

func (l *logRecorder) Unwrap() http.ResponseWriter { return l.ResponseWriter }

func (l *logRecorder) Flush() {
	if flusher, ok := l.ResponseWriter.(http.Flusher); ok {
		flusher.Flush()
	}
}

func (l *logRecorder) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	hijacker, ok := l.ResponseWriter.(http.Hijacker)
	if !ok {
		return nil, nil, errors.New("response writer does not support hijacking")
	}
	return hijacker.Hijack()
}

func requestLogger(next http.Handler) http.Handler {
	return requestLoggerWithDeferredID(false, next)
}

func requestLoggerWithDeferredID(deferInternalID bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		ctx := r.Context()
		requestID := logging.RequestIDFromContext(ctx)
		deferID := deferInternalID && requestID == "" && isInternalAPIPath(r.URL.Path)
		if requestID == "" && !deferID {
			requestID = logging.NewRequestID()
			ctx = logging.WithRequestID(ctx, requestID)
		}
		if logging.ScopeFromContext(ctx) == "" {
			ctx = logging.WithScope(ctx, logging.ScopePlatform)
		}
		r = r.WithContext(ctx)
		r.Header.Del(observability.RoutePatternHeader)
		if requestID != "" {
			r.Header.Set(logging.RequestIDHeader, requestID)
			w.Header().Set(logging.RequestIDHeader, requestID)
		}
		resolveRequestID := func() (context.Context, string) {
			id := requestID
			logCtx := r.Context()
			if id == "" {
				id = w.Header().Get(logging.RequestIDHeader)
				if id == "" {
					id = logging.NewRequestID()
				}
				logCtx = logging.WithRequestID(logCtx, id)
			}
			return logCtx, id
		}
		if isWebSocketUpgrade(r) {
			rec := &logRecorder{ResponseWriter: w}
			next.ServeHTTP(rec, r)
			logCtx, id := resolveRequestID()
			if rec.status >= http.StatusBadRequest {
				slog.InfoContext(logCtx, "request", "method", r.Method, "route", observability.RequestRoute(r), "request_id", id, "status", rec.status, "duration", time.Since(start).String())
				return
			}
			slog.InfoContext(logCtx, "request", "method", r.Method, "route", observability.RequestRoute(r), "request_id", id, "duration", time.Since(start).String())
			return
		}
		rec := &logRecorder{ResponseWriter: w}
		next.ServeHTTP(rec, r)
		logCtx, id := resolveRequestID()
		if errors.Is(r.Context().Err(), context.Canceled) {
			slog.InfoContext(logCtx, "request", "method", r.Method, "route", observability.RequestRoute(r), "request_id", id, "status", 499, "outcome", "canceled", "duration", time.Since(start).String())
			return
		}
		if rec.status == 0 {
			rec.status = http.StatusOK
		}
		// Railway's check and uptime monitors poll these every few seconds; a
		// line per healthy probe only buried real traffic. ERP's chi router
		// already emits structured http.request.completed logs for its routes.
		if (isHealthProbePath(r.URL.Path) || isERPOwnedPath(r.URL.Path)) && rec.status < http.StatusInternalServerError {
			return
		}
		// Status makes 5xx greppable in Railway logs, which are the only error
		// surface when no Sentry DSN is configured.
		slog.InfoContext(logCtx, "request", "method", r.Method, "route", observability.RequestRoute(r), "request_id", id, "status", rec.status, "duration", time.Since(start).String())
	})
}

func isHealthProbePath(path string) bool {
	return path == "/healthz" || path == "/readyz"
}

func isERPOwnedPath(path string) bool {
	return path == "/api/v1" || strings.HasPrefix(path, "/api/v1/") ||
		path == "/api/platform" || strings.HasPrefix(path, "/api/platform/") ||
		path == "/openapi.json" ||
		path == "/docs" || strings.HasPrefix(path, "/docs/") ||
		path == "/workerz" || path == "/startupz" || path == "/metrics"
}
