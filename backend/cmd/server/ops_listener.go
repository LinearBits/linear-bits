package main

import (
	"context"
	"crypto/subtle"
	"log/slog"
	"net/http"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/metrics"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// opsHandler is everything the operations listener serves: /metrics for a
// scraper, behind the bearer token when one is configured. It is a separate
// mux on a separate listener and is never mounted on the public one, so no
// public route, proxy rule or CORS policy can expose it.
func opsHandler(registry *metrics.Registry, token string) http.Handler {
	mux := http.NewServeMux()
	scrape := registry.Handler()
	mux.Handle("/metrics", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if token != "" && !bearerMatches(r.Header.Get("Authorization"), token) {
			w.Header().Set("WWW-Authenticate", `Bearer realm="ops"`)
			httputil.WriteErrForRequest(w, r, http.StatusUnauthorized, "unauthorized", "metrics token required")
			return
		}
		scrape.ServeHTTP(w, r)
	}))
	return mux
}

func bearerMatches(header, token string) bool {
	const prefix = "Bearer "
	if len(header) <= len(prefix) || !strings.EqualFold(header[:len(prefix)], prefix) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(strings.TrimSpace(header[len(prefix):])), []byte(token)) == 1
}

// startOpsListener serves /metrics on cfg.Addr until ctx ends and returns a
// wait function that blocks until its graceful shutdown finishes. A failure to
// bind is logged, not fatal: losing metrics must not take the API down.
func startOpsListener(ctx context.Context, stopCtx func() context.Context, ops config.Ops, registry *metrics.Registry) func() {
	if !ops.Enabled() {
		return func() {}
	}
	srv := newHTTPServer(ops.Addr, opsHandler(registry, ops.MetricsToken))
	var wg sync.WaitGroup
	safe.GoWG(ctx, &wg, "ops-listener", func(ctx context.Context) {
		if err := serve(ctx, stopCtx, srv, srv.ListenAndServe); err != nil {
			slog.ErrorContext(ctx, "ops listener stopped", "addr", ops.Addr, "error", err)
		}
	})
	return wg.Wait
}
