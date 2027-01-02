package server

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// ShutdownDrainTimeout is how long the server lets in-flight requests
// finish after SIGTERM. Every route budget below stays under it, with a few
// seconds to write the answer; the relay stop, app Close and the Sentry flush
// follow it inside Railway's drainingSeconds (cmd/server
// TestShutdownBudgetFitsRailwayDrain).
const ShutdownDrainTimeout = 79 * time.Second

const (
	defaultAPITimeout = 10 * time.Second
	// webhookRouteTimeout covers two sequential 7s Stripe fetches plus DB unwind
	// (applySubscription may hydrate then re-fetch under the profile lock).
	webhookRouteTimeout = 25 * time.Second
	aiRouteTimeoutCloud = 55 * time.Second
	storageRouteTimeout = 75 * time.Second
	// progressAttemptsRouteTimeout covers batched event writes that may include
	// up to maxAttemptsBatch rows and several ACL checks.
	progressAttemptsRouteTimeout = 30 * time.Second
	// guestImportRouteTimeout covers the one-shot guest->account migration:
	// up to ~25k rows across 8 sections in one transaction (see
	// learning.ImportGuestSnapshot). defaultAPITimeout is sized for ordinary
	// CRUD, not the single largest write this service makes.
	guestImportRouteTimeout = 60 * time.Second
	// A 50 MiB lesson video gets the same budget as a 50 MB voice job source:
	// a longer one outlived the shutdown drain, so a deploy cut it off
	// mid-upload anyway.
	lessonMediaUploadRouteTimeout = uploadRouteTimeout
	// uploadRouteTimeout covers reading the large bodies maxRequestBodyBytes
	// admits: a voice sample (15 MB), a voice job source (50 MB), a feedback
	// report with its screenshot (4.5 MB). The deadline starts before the body
	// is read, so on the 10 s default a slow uplink answered 503 after the bytes
	// arrived — and a feedback report lost its words along with the picture.
	// Kept at the storage budget, inside the shutdown drain. The value lives in
	// httproute, where an upload route declares it at registration.
	uploadRouteTimeout = httproute.UploadTimeout
	// adminBookRouteTimeout bounds the private PDF download until its first
	// byte. Once ServeContent starts the body, deadlineResponseWriter streams on
	// and WriteTimeout bounds the transfer, so a longer budget bought nothing
	// but a route that outlived the shutdown drain.
	adminBookRouteTimeout = storageRouteTimeout
	// accountDataRouteTimeout covers the data-export and erasure routes. Each
	// calls the Jobs service on its own 15 s (export) or 20 s (erase) budget, and
	// closure and operator erasure cancel Stripe before it and run the whole
	// erasure plan in one transaction after it. On the 10 s default the Jobs
	// call alone could outlive the request, and a closure cut off there has
	// already ended the subscription without erasing anything.
	accountDataRouteTimeout = storageRouteTimeout
	// mailRouteTimeout covers the routes that write a row and then send one
	// mail before answering. The provider call has its own 15 s budget
	// (shared/mail resendSendTimeout); on the 10 s default a slow provider was
	// cut off after the row was saved, so an operator's support reply answered
	// 503 although it was stored (and often delivered), and the retry posted and
	// mailed it to the customer a second time.
	mailRouteTimeout = 30 * time.Second
	// aiKeyRouteTimeout covers saving or re-pointing a coach key, which first
	// proves it with a live completion on a 20 s budget, retries included
	// (profile.validateAIProviderCredential). On the 10 s default a slow
	// provider answered 503 and the key was never saved.
	aiKeyRouteTimeout = 30 * time.Second
	// oauthCallbackRouteTimeout covers a provider round trip: the code exchange
	// and, for GitHub, /user and /user/emails, each on a 12 s client timeout.
	// The callback is a top-level navigation, so running out of the 10 s
	// default left the person on a raw JSON 503 page instead of the redirect
	// back to the app, with the single-use state already spent.
	oauthCallbackRouteTimeout = 30 * time.Second
	// otpRouteTimeout covers one Twilio Verify call on its 12 s client. On the
	// 10 s default a slow Twilio answered after the route gave up: the SMS was
	// sent and counted against the budget, but the challenge was cancelled.
	otpRouteTimeout = 30 * time.Second
	// mcpSyncRouteTimeout covers connecting to a member's external MCP server and
	// listing its tools, on that client's 20 s timeout. On the 10 s default a
	// server slow enough to need more could be added but never synced again.
	mcpSyncRouteTimeout = 30 * time.Second
	// maxDeclaredBudget caps a path-family budget a subsystem declares
	// (httproute.Budget; the embedded Jobs runtime's routes and notification
	// streams), keeping every declared route inside the shutdown drain.
	maxDeclaredBudget = storageRouteTimeout
)

func aiRouteTimeoutDuration() time.Duration {
	return aiRouteTimeoutCloud
}

// aiRoutePrefixes lists Learn AI / padML routes that can exceed the default API
// timeout. Jobs routes declare their own budget (httproute.Budget).
var aiRoutePrefixes = []string{
	"/api/learning/ai",
	"/api/learning/mastery",
	"/api/learning/similar",
	"/api/learning/misconceptions",
	"/api/learning/recommendations",
	"/api/learning/fsrs-params",
	// Pad ML gateway: insights, tools and the staff console (20s model budget).
	"/api/learning/ml",
	"/api/resume/questions",
	"/api/resume/evaluate",
	// Studio generation asks for up to 3,600 tokens; the OpenAI client's 45s
	// timeout assumes this deadline, not the 10s default.
	"/api/admin/youtube/ai/",
	"/api/studio/youtube/ai/",
}

// isAIRoute reports whether the request may invoke an LLM / padML path.
func isAIRoute(r *http.Request) bool {
	path := r.URL.Path
	for _, prefix := range aiRoutePrefixes {
		if strings.HasPrefix(path, prefix) {
			return true
		}
	}
	return false
}

func isStorageIntegrationRoute(r *http.Request) bool {
	return strings.HasPrefix(r.URL.Path, "/api/profiles/me/integrations/storage/") ||
		strings.HasPrefix(r.URL.Path, "/api/integrations/storage/")
}

func isProgressAttemptsRoute(r *http.Request) bool {
	return r.URL.Path == "/api/progress/attempts"
}

func isGuestImportRoute(r *http.Request) bool {
	return r.URL.Path == "/api/learning/guest-import"
}

func isLessonMediaUploadRoute(r *http.Request) bool {
	return r.Method == http.MethodPost && r.URL.Path == "/api/admin/lesson-media"
}

// isUploadRoute reports whether r reads megabytes on a long budget: a route
// that declared both a body above the default and its own deadline, or the
// admin source-map upload.
func (p routePolicy) isUploadRoute(r *http.Request) bool {
	if opts, ok := p.declared(r); ok && opts.Timeout > 0 && opts.MaxBody > defaultMaxRequestBodyBytes {
		return true
	}
	return isErrorSourceMapUploadRoute(r)
}

// isErrorSourceMapUploadRoute is the admin source-map upload, POST
// /api/admin/error-source-maps/{release}/{asset} (internal/domains/admin/admin), whose
// handler takes up to 8 MiB of map.
func isErrorSourceMapUploadRoute(r *http.Request) bool {
	return r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, "/api/admin/error-source-maps/")
}

func isBillingWebhookRoute(r *http.Request) bool {
	return r.Method == http.MethodPost && r.URL.Path == "/api/billing/webhook"
}

func isAccountDataRoute(r *http.Request) bool {
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/api/profiles/me/export":
		return true
	case r.Method == http.MethodPost && r.URL.Path == "/api/profiles/me/delete":
		return true
	case r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, "/api/admin/users/") &&
		strings.HasSuffix(r.URL.Path, "/anonymize"):
		return true
	default:
		return false
	}
}

// isAIKeyRoute is the writes that validate a coach key against its provider
// before storing it: the per-provider PUT/PATCH.
func isAIKeyRoute(r *http.Request) bool {
	return (r.Method == http.MethodPut || r.Method == http.MethodPatch) &&
		strings.HasPrefix(r.URL.Path, "/api/profiles/me/integrations/ai/")
}

func isOAuthCallbackRoute(r *http.Request) bool {
	if r.Method != http.MethodGet {
		return false
	}
	switch r.URL.Path {
	case "/api/auth/google/callback", "/api/auth/github/callback":
		return true
	default:
		return false
	}
}

func isOTPRoute(r *http.Request) bool {
	return r.Method == http.MethodPost &&
		(r.URL.Path == "/api/auth/otp/start" || r.URL.Path == "/api/auth/otp/verify")
}

// isMCPSyncRoute is the per-server routes that call the external MCP server:
// a sync, and an edit, which syncs when it changes the connection.
func isMCPSyncRoute(r *http.Request) bool {
	server, ok := strings.CutPrefix(r.URL.Path, "/api/mcp/servers/")
	return ok && server != "" &&
		(r.Method == http.MethodPatch || r.Method == http.MethodPost && strings.HasSuffix(server, "/sync"))
}

// isMailRoute is the routes that send their mail synchronously: the operator
// support reply, a resent activation link and a console-sent password reset.
func isMailRoute(r *http.Request) bool {
	if r.Method != http.MethodPost {
		return false
	}
	path := r.URL.Path
	switch {
	case path == "/api/auth/resend-activation":
		return true
	case strings.HasPrefix(path, "/api/admin/feedback/") && strings.HasSuffix(path, "/reply"):
		return true
	case strings.HasPrefix(path, "/api/admin/users/") && strings.HasSuffix(path, "/password-reset"):
		return true
	default:
		return false
	}
}

// aiRouteTimeout applies the route's deadline without moving the handler into a
// detached goroutine or buffering its response. Keeping ServeHTTP synchronous
// is important: admissionLimit must retain its slot until the handler actually
// returns, including when downstream work ignores context cancellation.
//
// The deadline a route declared at registration wins; the URL matchers below
// answer for every route that declared none.
func (p routePolicy) aiRouteTimeout(next http.Handler) http.Handler {
	return routeDeadline(next, func(r *http.Request) time.Duration {
		if opts, ok := p.declared(r); ok && opts.Timeout > 0 {
			return opts.Timeout
		}
		if isAIRoute(r) {
			return aiRouteTimeoutDuration()
		}
		if isProgressAttemptsRoute(r) {
			return progressAttemptsRouteTimeout
		}
		if isStorageIntegrationRoute(r) {
			return storageRouteTimeout
		}
		if isGuestImportRoute(r) {
			return guestImportRouteTimeout
		}
		if isLessonMediaUploadRoute(r) {
			return lessonMediaUploadRouteTimeout
		}
		if isErrorSourceMapUploadRoute(r) {
			return uploadRouteTimeout
		}
		if isBillingWebhookRoute(r) {
			return webhookRouteTimeout
		}
		if isAccountDataRoute(r) {
			return accountDataRouteTimeout
		}
		if isMailRoute(r) {
			return mailRouteTimeout
		}
		if isMCPSyncRoute(r) {
			return mcpSyncRouteTimeout
		}
		if isAIKeyRoute(r) {
			return aiKeyRouteTimeout
		}
		if isOAuthCallbackRoute(r) {
			return oauthCallbackRouteTimeout
		}
		if isOTPRoute(r) {
			return otpRouteTimeout
		}
		if b, ok := p.budget(r); ok {
			return b.Timeout
		}
		if (r.Method == http.MethodGet || r.Method == http.MethodHead) && r.URL.Path == "/api/admin/books/problem-memory-rooms.pdf" {
			return adminBookRouteTimeout
		}
		return defaultAPITimeout
	})
}

// routeDeadline leaves WebSocket upgrades alone: the socket outlives any
// request deadline, and the upgrade must reach the server's own writer to hijack it.
func routeDeadline(next http.Handler, duration func(*http.Request) time.Duration) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if isWebSocketUpgrade(r) {
			next.ServeHTTP(w, r)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), duration(r))
		defer cancel()
		ww := &deadlineResponseWriter{ResponseWriter: w, ctx: ctx}
		next.ServeHTTP(ww, r.WithContext(ctx))
		ww.finish()
	})
}

// deadlineResponseWriter preserves streaming for successful responses. If a
// handler has not started its response before the deadline, its first write (or
// its return) emits the same JSON 503 contract used by the old TimeoutHandler.
type deadlineResponseWriter struct {
	http.ResponseWriter
	ctx         context.Context
	wroteHeader bool
	timedOut    bool
}

func (w *deadlineResponseWriter) WriteHeader(status int) {
	if w.wroteHeader {
		return
	}
	if w.deadlineExceeded() {
		w.writeTimeout()
		return
	}
	w.wroteHeader = true
	w.ResponseWriter.WriteHeader(status)
}

func (w *deadlineResponseWriter) Write(payload []byte) (int, error) {
	if w.timedOut {
		return 0, http.ErrHandlerTimeout
	}
	if !w.wroteHeader && w.deadlineExceeded() {
		w.writeTimeout()
		return 0, http.ErrHandlerTimeout
	}
	if !w.wroteHeader {
		w.wroteHeader = true
	}
	return w.ResponseWriter.Write(payload)
}

func (w *deadlineResponseWriter) Flush() {
	_ = w.FlushError()
}

func (w *deadlineResponseWriter) FlushError() error {
	if w.timedOut {
		return http.ErrHandlerTimeout
	}
	if !w.wroteHeader && w.deadlineExceeded() {
		w.writeTimeout()
		return http.ErrHandlerTimeout
	}
	w.wroteHeader = true
	return http.NewResponseController(w.ResponseWriter).Flush()
}

func (w *deadlineResponseWriter) finish() {
	if !w.wroteHeader && w.deadlineExceeded() {
		w.writeTimeout()
	}
}

func (w *deadlineResponseWriter) deadlineExceeded() bool {
	return w.ctx.Err() == context.DeadlineExceeded
}

func (w *deadlineResponseWriter) writeTimeout() {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	w.timedOut = true
	w.Header().Del("Content-Length")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.ResponseWriter.WriteHeader(http.StatusServiceUnavailable)
	_, _ = w.ResponseWriter.Write([]byte(httputil.TimeoutErrBody()))
}

func (w *deadlineResponseWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
