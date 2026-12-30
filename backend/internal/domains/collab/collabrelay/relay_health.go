package collabrelay

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httputil"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/egress"
	sharedhttputil "github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/netguard"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Upstream is the loopback host:port of the child, empty when it never started
// or is between a crash and its restart.
func (r *Relay) Upstream() string {
	if r == nil {
		return ""
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.upstream
}

type collabNotReadyResponse struct {
	Status string `json:"status"`
	OK     bool   `json:"ok"`
	Collab string `json:"collab"`
}

// Mount serves /collab from the child and fails /readyz while the child is down.
func (r *Relay) Mount(next http.Handler) http.Handler {
	if r == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path == "/collab" || strings.HasPrefix(req.URL.Path, "/collab/") {
			r.mu.Lock()
			proxy := r.proxy
			r.mu.Unlock()
			if proxy == nil {
				sharedhttputil.WriteErrForRequest(w, req, http.StatusBadGateway, "collab_unavailable", "collab relay unavailable")
				return
			}
			proxy.ServeHTTP(w, req)
			return
		}
		if req.URL.Path == "/readyz" && (req.Method == http.MethodGet || req.Method == http.MethodHead) {
			if err := r.Healthy(req.Context()); err != nil {
				sharedhttputil.WriteJSON(w, http.StatusServiceUnavailable, collabNotReadyResponse{
					Status: "not_ready",
					OK:     false,
					Collab: "unavailable",
				})
				return
			}
		}
		next.ServeHTTP(w, req)
	})
}

// Healthy is nil when the child answered /healthz recently.
func (r *Relay) Healthy(ctx context.Context) error {
	if r == nil {
		return errors.New("collab relay unavailable")
	}
	if r.fail != nil {
		return r.fail
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	r.mu.Lock()
	upstream, running := r.upstream, r.child
	if upstream == "" || (running != nil && running.exited()) {
		r.mu.Unlock()
		return errRelayStopped
	}
	if !r.checked.IsZero() && time.Since(r.checked) < healthCache {
		err := r.healthErr
		r.mu.Unlock()
		return err
	}
	check := r.check
	if check == nil {
		check = &healthCheck{done: make(chan struct{})}
		r.check = check
		safe.GoFunc("collab.relay.health", func() { r.probeHealth(upstream, check) })
	}
	r.mu.Unlock()

	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-check.done:
		return check.err
	}
}

func (r *Relay) probeHealth(upstream string, check *healthCheck) {
	err := errors.New("collab relay health probe interrupted")
	defer func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		if r.check == check {
			r.check = nil
			if r.child != nil && r.child.exited() {
				err = errRelayStopped
			}
			r.checked = time.Now()
			r.healthErr = err
		} else {
			err = errRelayStopped
		}
		check.err = err
		close(check.done)
	}()
	err = probe(context.Background(), upstream)
}

// Shutdown sends SIGTERM so the child can flush documents, then waits. It also
// ends supervision, so the exit it causes is not answered with a restart.
// A second call waits for the first and returns the same result.
func (r *Relay) Shutdown(ctx context.Context) error {
	if r == nil {
		return nil
	}
	r.stopOnce.Do(func() {
		r.stopErr = r.stop(ctx)
	})
	return r.stopErr
}

func (r *Relay) stop(ctx context.Context) error {
	r.mu.Lock()
	r.stopping = true
	cur := r.child
	cancelRestart := r.cancelRestart
	if r.stopCh != nil {
		close(r.stopCh)
	}
	r.mu.Unlock()
	if cancelRestart != nil {
		cancelRestart()
	}

	var err error
	if cur != nil {
		err = cur.terminate(ctx)
	}
	if r.supervised != nil && r.spawn != nil {
		select {
		case <-r.supervised:
		case <-ctx.Done():
			if err == nil {
				err = ctx.Err()
			}
		}
	}
	return err
}

func waitUntilListening(ctx context.Context, c *child, limit time.Duration) error {
	deadline := time.NewTimer(limit)
	defer deadline.Stop()
	tick := time.NewTicker(50 * time.Millisecond)
	defer tick.Stop()
	var last error
	for {
		if c.exited() {
			// The probe error only says the port refused; the exit says why.
			return fmt.Errorf("collab relay exited before listening: %w", exitError(c.waitErr))
		}
		last = probe(ctx, c.upstream)
		if last == nil {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-deadline.C:
			return fmt.Errorf("collab relay did not become healthy before boot deadline (%s): %w", limit, last)
		case <-tick.C:
		}
	}
}

var probeHTTPClient = egress.NewClient(egress.Options{
	Name:       "collab_relay_health",
	Timeout:    healthTimeout,
	NoRedirect: true,
	Transport: &http.Transport{
		DialContext:           (&net.Dialer{Timeout: 2 * time.Second}).DialContext,
		ResponseHeaderTimeout: healthTimeout,
		IdleConnTimeout:       30 * time.Second,
		MaxIdleConnsPerHost:   4,
	},
})

func probe(ctx context.Context, upstream string) error {
	if upstream == "" {
		return errors.New("collab relay unavailable")
	}
	probeCtx, cancel := context.WithTimeout(ctx, healthTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(probeCtx, http.MethodGet, "http://"+upstream+"/healthz", nil)
	if err != nil {
		return err
	}
	resp, err := probeHTTPClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	// Read to the end so the next probe reuses this connection: /readyz and the
	// boot wait probe every few seconds, and an unread body closed the
	// connection each time.
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4<<10))
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("collab relay health %d", resp.StatusCode)
	}
	return nil
}

func newProxy(upstream string) http.Handler {
	target := &url.URL{Scheme: "http", Host: upstream, Path: "/"}
	return &httputil.ReverseProxy{
		Rewrite: func(pr *httputil.ProxyRequest) {
			pr.SetURL(target)
			pr.Out.URL.Path = "/"
			pr.Out.URL.RawPath = ""
			// The child authenticates by collab token; the visitor's session
			// and the edge secret stay out of reach of its npm dependencies,
			// as the API's own secrets do (relayEnvAllowed).
			pr.Out.Header.Del("Cookie")
			pr.Out.Header.Del("Authorization")
			pr.Out.Header.Del("X-LinearBits-Edge-Secret")
			if addr := relayClientAddress(pr.In); addr != "" {
				pr.Out.Header.Set("X-Forwarded-For", addr)
			}
		},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, _ error) {
			sharedhttputil.WriteErrForRequest(w, r, http.StatusBadGateway, "collab_unavailable", "collab relay unavailable")
		},
	}
}

// relayClientAddress is the one X-Forwarded-For hop the relay keys its
// per-address limits on (unauthenticated sockets, authentications). Rewrite
// strips the visitor's own forwarding headers, so without it every embedded
// socket came from loopback and those limits never applied. The address is resolved like every other API limit
// (clientip.From: edge secret, trusted proxy headers, socket peer), IPv6 is
// collapsed to its /64 as clientip.LimitKey does, and a proxy or private
// address is left out: it is the platform's ingress, and keying on it would
// put every browser in one bucket.
func relayClientAddress(r *http.Request) string {
	addr, err := netip.ParseAddr(clientip.From(r))
	if err != nil {
		return ""
	}
	addr = addr.Unmap().WithZone("")
	if netguard.IsBlockedAddr(addr) {
		return ""
	}
	if addr.Is6() {
		prefix, err := addr.Prefix(64)
		if err != nil {
			return ""
		}
		addr = prefix.Addr()
	}
	return addr.String()
}

func serverDir() (string, error) {
	if dir := config.String("HOCUSPOCUS_SERVER_DIR"); dir != "" {
		if _, err := os.Stat(filepath.Join(dir, "server.mjs")); err != nil {
			return "", fmt.Errorf("collab relay: %s: %w", dir, err)
		}
		return dir, nil
	}
	var candidates []string
	if wd, err := os.Getwd(); err == nil {
		candidates = append(candidates,
			filepath.Join(wd, "linear-services", "hocuspocus"),
			filepath.Join(wd, "..", "linear-services", "hocuspocus"),
		)
	}
	if exe, err := os.Executable(); err == nil {
		dir := filepath.Dir(exe)
		candidates = append(candidates, filepath.Join(dir, "hocuspocus"))
	}
	candidates = append(candidates, "/app/hocuspocus")
	for _, dir := range candidates {
		if _, err := os.Stat(filepath.Join(dir, "server.mjs")); err == nil {
			return dir, nil
		}
	}
	return "", errors.New("collab relay: server.mjs not found; set HOCUSPOCUS_SERVER_DIR")
}

// relayEnvAllowed reports whether an API environment variable reaches the
// relay child: its own settings, the database, the deploy markers
// isHostedDeploy reads and process basics. Everything else the API holds
// (Stripe, OAuth, session keys) stays out of reach of the relay's npm deps.
func relayEnvAllowed(key string) bool {
	switch key {
	case "PATH", "HOME", "TMPDIR", "TZ", "LANG", "DATABASE_URL", "ALLOWED_ORIGINS",
		"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID",
		"SSL_CERT_FILE", "SSL_CERT_DIR":
		return true
	}
	for _, prefix := range []string{"HOCUSPOCUS_", "NODE_", "PG", "LC_"} {
		if strings.HasPrefix(key, prefix) {
			return true
		}
	}
	return false
}

// childEnv is the Hocuspocus process environment. PORT is the relay's own
// port: the API's PORT must not be inherited or the child binds the public port.
func childEnv(apiPort, relayPort string) []string {
	keep := make(map[string]string)
	for _, entry := range config.Environ() {
		key, val, ok := strings.Cut(entry, "=")
		if !ok || !relayEnvAllowed(key) {
			continue
		}
		switch key {
		case "HOCUSPOCUS_PORT", "HOCUSPOCUS_BIND", "HOCUSPOCUS_AUTHZ_URL":
			continue
		}
		keep[key] = val
	}
	keep["PORT"] = relayPort
	keep["HOCUSPOCUS_PORT"] = relayPort
	keep["HOCUSPOCUS_BIND"] = "127.0.0.1"
	if strings.TrimSpace(keep["HOCUSPOCUS_TRUST_PROXY_HEADERS"]) == "" {
		keep["HOCUSPOCUS_TRUST_PROXY_HEADERS"] = "true"
	}
	if databaseURL := strings.TrimSpace(keep["HOCUSPOCUS_DATABASE_URL"]); databaseURL != "" {
		keep["DATABASE_URL"] = databaseURL
	}
	delete(keep, "HOCUSPOCUS_DATABASE_URL")
	if strings.TrimSpace(keep["HOCUSPOCUS_ALLOWED_ORIGINS"]) == "" {
		if origins := strings.TrimSpace(keep["ALLOWED_ORIGINS"]); origins != "" {
			keep["HOCUSPOCUS_ALLOWED_ORIGINS"] = origins
		}
	}
	if strings.TrimSpace(keep["HOCUSPOCUS_AUTH_SECRET"]) != "" {
		keep["HOCUSPOCUS_AUTHZ_URL"] = "http://127.0.0.1:" + apiPort + "/api/collab/authz"
	} else if !config.IsProduction() && strings.TrimSpace(keep["HOCUSPOCUS_ALLOW_INSECURE"]) == "" {
		keep["HOCUSPOCUS_ALLOW_INSECURE"] = "true"
	}
	// The relay reads APP_ENV/GO_ENV/ENVIRONMENT itself, but this verdict is the
	// API's and the explicit flag keeps the two origin policies from drifting
	// (loopback origins are admitted only outside hosted deploys, on both).
	if config.IsProduction() {
		keep["HOCUSPOCUS_HOSTED"] = "1"
	}
	env := make([]string, 0, len(keep))
	for key, val := range keep {
		env = append(env, key+"="+val)
	}
	return env
}
