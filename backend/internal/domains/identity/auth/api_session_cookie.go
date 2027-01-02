package auth

import (
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func crossSiteCookiesEnabled(origins config.Origins) bool {
	// SameSite=None + Partitioned only when COOKIE_CROSS_SITE is set behind an
	// origin allowlist. ALLOWED_ORIGINS alone means Lax+Secure so SPAs on
	// *.linearbits.com sharing the same-origin linearbits.com API get true SSO (no CHIPS).
	return origins.AllowedOrigins != "" && origins.CookieCrossSite
}

// warnIgnoredCrossSiteCookies logs once, at boot, when COOKIE_CROSS_SITE is
// set without the ALLOWED_ORIGINS allowlist it needs.
func warnIgnoredCrossSiteCookies(origins config.Origins) {
	if origins.AllowedOrigins == "" && origins.CookieCrossSite {
		slog.Warn("auth: COOKIE_CROSS_SITE ignored — set ALLOWED_ORIGINS to enable cross-site cookies safely")
	}
}

// isDevHost reports whether a host only ever resolves inside a developer's
// machine or LAN. Phone testing against a private IP is still plain HTTP, so
// those origins must not push the session cookie into Secure-only mode.
func isDevHost(host string) bool {
	lower := strings.ToLower(host)
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && (ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast())
}

// localHTTPOriginsOnly parses the allowlist directly rather than going through
// parseWebOriginOrURL, which is the stricter OAuth redirect validator and only
// admits loopback for plain HTTP.
func localHTTPOriginsOnly(raw string) bool {
	found := false
	for _, candidate := range strings.Split(raw, ",") {
		candidate = strings.TrimSpace(candidate)
		if candidate == "" {
			continue
		}
		parsed, err := url.Parse(candidate)
		if err != nil || parsed.Scheme != "http" || parsed.Host == "" || parsed.User != nil {
			return false
		}
		if !isDevHost(parsed.Hostname()) {
			return false
		}
		found = true
	}
	return found
}

func sessionCookieSecure(origins config.Origins) bool {
	if config.IsProduction() {
		return true
	}
	if origins.AllowedOrigins != "" {
		return !localHTTPOriginsOnly(origins.AllowedOrigins)
	}
	for _, public := range []string{origins.APIPublicURL, origins.AppURL} {
		if origin, ok := parseWebOriginOrURL(public, false); ok && strings.HasPrefix(origin, "https://") {
			return true
		}
	}
	return false
}

type sessionResponseWriter struct {
	http.ResponseWriter
	request  *http.Request
	sessions *scs.SessionManager
	written  bool
	failed   bool
}

// Unwrap exposes the underlying writer so http.ResponseController / websocket
// Accept can reach Hijacker through middleware wrapping.
func (sw *sessionResponseWriter) Unwrap() http.ResponseWriter {
	return sw.ResponseWriter
}

func (sw *sessionResponseWriter) Write(b []byte) (int, error) {
	if sw.failed {
		return len(b), nil
	}
	if !sw.written {
		if err := sw.commit(); err != nil {
			sw.writeCommitError(err)
			return len(b), nil
		}
		sw.written = true
	}
	return sw.ResponseWriter.Write(b)
}

func (sw *sessionResponseWriter) WriteHeader(code int) {
	if sw.failed {
		return
	}
	if !sw.written {
		if err := sw.commit(); err != nil {
			sw.writeCommitError(err)
			return
		}
		sw.written = true
	}
	sw.ResponseWriter.WriteHeader(code)
}

func (sw *sessionResponseWriter) Flush() {
	_ = sw.FlushError()
}

func (sw *sessionResponseWriter) FlushError() error {
	if sw.failed {
		return nil
	}
	if !sw.written {
		if err := sw.commit(); err != nil {
			sw.writeCommitError(err)
			return err
		}
		sw.written = true
	}
	return http.NewResponseController(sw.ResponseWriter).Flush()
}

func (sw *sessionResponseWriter) commit() error {
	ctx := sw.request.Context()
	switch sw.sessions.Status(ctx) {
	case scs.Modified:
		token, expiry, err := sw.sessions.Commit(ctx)
		if err != nil {
			return err
		}
		sw.sessions.WriteSessionCookie(ctx, sw.ResponseWriter, token, expiry)
	case scs.Destroyed:
		sw.sessions.WriteSessionCookie(ctx, sw.ResponseWriter, "", time.Time{})
	}
	return nil
}

func (sw *sessionResponseWriter) writeCommitError(err error) {
	if httputil.IsRequestCanceled(sw.request, err) {
		sw.written = true
		sw.failed = true
		return
	}
	slog.Error("auth: session commit failed", "error", err)
	sw.written = true
	sw.failed = true
	httputil.WriteErr(sw.ResponseWriter, http.StatusInternalServerError, "session error")
}
