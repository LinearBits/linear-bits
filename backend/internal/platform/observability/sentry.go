// Package observability wires crash reporting for the pad service.
//
// Everything here is a no-op when SENTRY_DSN is empty: Init reports false,
// CaptureError returns immediately and Middleware hands the request straight to
// the next handler. That makes it safe to deploy before a DSN exists — which is
// the point, since until now a recovered panic reached slog and nothing else.
//
// NewSentryHandler fans slog.Error and slog.Warn (and Info tagged sentry=true)
// into Sentry while still writing JSON to the wrapped handler.
package observability

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	sentry "github.com/getsentry/sentry-go"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

type sentryState struct {
	initOnce sync.Once
	enabled  atomic.Bool
	testSink atomic.Pointer[func(testCapture)]
}

var sentryRT sentryState

// Init reads SENTRY_DSN once per process and is safe to call from anywhere on
// the startup path. Returns whether reporting is actually on.
func Init() bool {
	sentryRT.initOnce.Do(func() {
		settings := config.LoadSentry()
		dsn := settings.DSN
		if dsn == "" {
			// The first-party collector is wired after the database opens.
			if config.IsProduction() {
				slog.Warn("sentry: vendor reporting disabled; first-party collection starts after database initialization")
			}
			return
		}
		// SENTRY_RELEASE is nobody's job to set per-deploy; Railway already
		// injects the commit sha, so releases differentiate without any wiring.
		err := sentry.Init(sentry.ClientOptions{
			Dsn:         dsn,
			Environment: settings.Environment,
			Release:     settings.Release,
			// Request bodies carry resumes, notes and credentials, and headers
			// carry the session cookie. Nothing this service handles belongs in
			// a third-party incident report.
			//
			// Deliberately the deprecated flag: the SDK resolves a nil
			// DataCollection from it, while a non-nil DataCollection defaults
			// HTTPBodies to EVERY body type. "Fixing" the deprecation with an
			// empty DataCollection{} would start shipping request bodies.
			//nolint:staticcheck // SA1019: see above; replace only with an explicit no-bodies DataCollection.
			SendDefaultPII: false,
			EnableTracing:  false,
			BeforeSend:     scrubEventText,
		})
		if err != nil {
			// A bad DSN must not stop the service from booting.
			slog.Error("sentry init failed; error reporting stays off", "error", err)
			return
		}
		sentryRT.enabled.Store(true)
		slog.Info("sentry error reporting enabled")
	})
	return sentryRT.enabled.Load()
}

// sentryEnvironment names the deploy events belong to. Railway's development
// service runs with IsProduction() true too, so an unset SENTRY_ENVIRONMENT
// filed its panics and 5xx under production; Railway names each environment.
func sentryEnvironment() string {
	return config.LoadSentry().Environment
}

// Enabled reports whether Init found a usable DSN.
func Enabled() bool { return sentryRT.enabled.Load() }

// Flush gives queued events a bounded chance to leave before shutdown.
func Flush(timeout time.Duration) {
	if !sentryRT.enabled.Load() {
		return
	}
	sentry.Flush(timeout)
}

// CaptureError reports err with a small, deliberately body-free set of tags.
func CaptureError(err error, tags map[string]string) {
	captureSlogException(err, tags, nil)
}

// CaptureMessage reports a non-exception signal (warnings, opt-in info, or an
// error log that carried no error value). No-op when reporting is off.
func CaptureMessage(msg string, level sentry.Level, tags map[string]string, extra map[string]string) {
	msg = strings.TrimSpace(msg)
	if msg != "" {
		emitError("go."+string(level), msg, tags, extra)
	}
	if !sentryRT.enabled.Load() || msg == "" || !budgetAllows(level) {
		return
	}
	if sink := loadTestCaptureSink(); sink != nil {
		sink(testCapture{
			Kind:    "message",
			Message: msg,
			Level:   level,
			Tags:    copyStringMap(tags),
			Extra:   copyStringMap(extra),
		})
	}
	hub := sentry.CurrentHub().Clone()
	hub.ConfigureScope(func(scope *sentry.Scope) {
		scope.SetLevel(level)
		for key, value := range tags {
			scope.SetTag(key, value)
		}
		applyExtraContext(scope, extra)
	})
	hub.CaptureMessage(msg)
}

// CapturePanic reports a panic value that a recover() already swallowed.
func CapturePanic(value any, tags map[string]string) {
	emitError("go.panic", fmt.Sprint(value), tags, nil)
	if !sentryRT.enabled.Load() {
		return
	}
	if sink := loadTestCaptureSink(); sink != nil {
		sink(testCapture{
			Kind:  "panic",
			Level: sentry.LevelFatal,
			Tags:  copyStringMap(tags),
			Value: value,
		})
	}
	hub := sentry.CurrentHub().Clone()
	hub.ConfigureScope(func(scope *sentry.Scope) {
		scope.SetLevel(sentry.LevelFatal)
		for key, value := range tags {
			scope.SetTag(key, value)
		}
	})
	hub.Recover(value)
}

func captureSlogException(err error, tags map[string]string, extra map[string]string) {
	if err != nil && !errors.Is(err, context.Canceled) {
		emitError("go.error", err.Error(), tags, extra)
	}
	if !sentryRT.enabled.Load() || err == nil || !budgetAllows(sentry.LevelError) {
		return
	}
	if sink := loadTestCaptureSink(); sink != nil {
		sink(testCapture{
			Kind:  "exception",
			Err:   err,
			Level: sentry.LevelError,
			Tags:  copyStringMap(tags),
			Extra: copyStringMap(extra),
		})
	}
	hub := sentry.CurrentHub().Clone()
	hub.ConfigureScope(func(scope *sentry.Scope) {
		for key, value := range tags {
			scope.SetTag(key, value)
		}
		applyExtraContext(scope, extra)
	})
	hub.CaptureException(err)
}

func applyExtraContext(scope *sentry.Scope, extra map[string]string) {
	if scope == nil || len(extra) == 0 {
		return
	}
	ctx := make(sentry.Context, len(extra))
	for key, value := range extra {
		ctx[key] = value
	}
	scope.SetContext("slog", ctx)
}

func copyStringMap(in map[string]string) map[string]string {
	if len(in) == 0 {
		return nil
	}
	out := make(map[string]string, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

// statusRecorder remembers the status line so the middleware can report 5xx.
//
// It does not implement http.Hijacker itself; only Unwrap exposes the writer
// underneath (http.ResponseController reaches Hijack through it). A plain type
// assertion on it fails, which breaks the WebSocket upgrade (the same G005 trap
// the session middleware documents), so the middlewares never wrap /ws
// upgrades: keep the isWebSocketUpgrade bypass.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(status int) {
	if r.status == 0 {
		r.status = status
	}
	r.ResponseWriter.WriteHeader(status)
}

func (r *statusRecorder) Write(b []byte) (int, error) {
	if r.status == 0 {
		r.status = http.StatusOK
	}
	return r.ResponseWriter.Write(b)
}

func (r *statusRecorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }

func (r *statusRecorder) Flush() {
	if flusher, ok := r.ResponseWriter.(http.Flusher); ok {
		flusher.Flush()
	}
}

// Middleware reports every 5xx the service answers with. It is a pass-through
// when reporting is off, and never wraps a WebSocket upgrade.
func Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if (!sentryRT.enabled.Load() && !hasErrorSink()) || IsWebSocketUpgrade(r) {
			next.ServeHTTP(w, r)
			return
		}
		recorder := &statusRecorder{ResponseWriter: w}
		// A 503 from a kill switch that is off is the feature drained on
		// purpose; reporting each one burned the event quota mid-incident.
		ctx, sawClosedFlag := featureflags.WithClosedNote(r.Context())
		next.ServeHTTP(recorder, r.WithContext(ctx))
		if recorder.status < 500 || errors.Is(r.Context().Err(), context.Canceled) ||
			(recorder.status == http.StatusServiceUnavailable && sawClosedFlag()) {
			return
		}
		route := RequestRoute(r)
		reqID := strings.TrimSpace(r.Header.Get("X-Request-ID"))
		if len(reqID) > 128 {
			reqID = reqID[:128]
		}
		CaptureError(&responseError{status: recorder.status, method: r.Method, path: route}, map[string]string{
			"source":      "http.5xx",
			"http.route":  route,
			"http.method": r.Method,
			"http.status": http.StatusText(recorder.status),
			"request_id":  reqID,
		})
	})
}

// RoutePatternHeader carries the matched API route pattern from the inner API
// mux out to the outer middlewares. The transport layer strips any client-sent
// copy before routing.
const RoutePatternHeader = "X-LinearBits-Route-Pattern"

// RequestRoute is the low-cardinality route label for logs and error events:
// the inner API pattern, else the outer mux pattern, else "unmatched".
func RequestRoute(r *http.Request) string {
	if route := r.Header.Get(RoutePatternHeader); route != "" {
		return route
	}
	if r.Pattern != "" {
		return r.Pattern
	}
	return "unmatched"
}

// IsWebSocketUpgrade reports whether r is a WebSocket upgrade request on one of
// the server's actual WebSocket endpoints. Checking only the Upgrade header
// lets callers bypass route deadlines, request logging, 5xx counting, and crash
// reporting on ordinary HTTP routes by sending a spoofed header.
func IsWebSocketUpgrade(r *http.Request) bool {
	if r == nil || r.Method != http.MethodGet || r.URL == nil {
		return false
	}
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
		return false
	}
	return isWebSocketPath(r.URL.Path)
}

func isWebSocketPath(path string) bool {
	switch path {
	case "/ws", "/api/v1/ws", "/collab":
		return true
	}
	if strings.HasPrefix(path, "/collab/") {
		return true
	}
	const interviewPrefix = "/api/v1/public/interview-canvas/"
	if strings.HasPrefix(path, interviewPrefix) && strings.HasSuffix(path, "/ws") {
		token := strings.TrimSuffix(strings.TrimPrefix(path, interviewPrefix), "/ws")
		return token != "" && !strings.Contains(token, "/")
	}
	const workflowPrefix = "/api/v1/public/workflow/tenants/"
	if strings.HasPrefix(path, workflowPrefix) {
		rest := strings.TrimPrefix(path, workflowPrefix)
		parts := strings.Split(rest, "/")
		return len(parts) == 3 && parts[0] != "" && parts[1] == "ws" && parts[2] != ""
	}
	return false
}

type responseError struct {
	status int
	method string
	path   string
}

func (e *responseError) Error() string {
	// requestRoute returns a ServeMux pattern, which already carries the method
	// ("PUT /api/x"). Prefixing e.method unconditionally produced Sentry titles
	// reading "Internal Server Error: PUT PUT /api/x".
	target := e.path
	if !strings.HasPrefix(target, e.method+" ") {
		target = e.method + " " + target
	}
	return http.StatusText(e.status) + ": " + target
}
