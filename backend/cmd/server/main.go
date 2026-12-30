package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collabrelay"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/garnet"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	mediahttp "github.com/LinearBits/linear-bits/internal/platform/media/http"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	httptransport "github.com/LinearBits/linear-bits/internal/transport/http"
	"github.com/LinearBits/linear-bits/realtime/hub"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/metrics"
	"github.com/LinearBits/linear-bits/shared/safe"
)

func main() {
	start := run
	if migrateOnlyRequested(os.Args[1:]) {
		start = runMigrateOnly
	}
	if err := start(); err != nil {
		os.Exit(1)
	}
}

// The SIGTERM budget. shutdownBudget is one deadline counted from the signal
// and must fit inside the deployment platform's drain window
// (TestShutdownBudgetFitsRailwayDrain). The HTTP drain comes first; then the
// collab relay stop and app Close run side by side, and the Sentry flush ends
// it. Each takes its own timeout or the time left, whichever is less.
const (
	shutdownBudget       = 95 * time.Second
	httpDrainTimeout     = httptransport.ShutdownDrainTimeout
	relayShutdownTimeout = 20 * time.Second
	sentryFlushTimeout   = 3 * time.Second
)

func run() error {
	// Setup structured logging. Init first so a missing prod DSN still warns
	// at boot; then wrap the JSON handler so Error/Warn (and opt-in Info)
	// fan out to Sentry when a DSN is present.
	jsonHandler := slog.NewJSONHandler(os.Stdout, nil)
	slog.SetDefault(slog.New(jsonHandler))

	// Init here (not only in the transport handler) so panics in background
	// workers started below are capturable, and the unset-DSN production
	// warning fires at boot. Init is Once-guarded; the later call is a no-op.
	observability.Init()
	var baseLogHandler slog.Handler = jsonHandler
	// The one read of the environment this process acts on: everything below
	// takes its settings from cfg.
	cfg, err := bootConfig()
	if err != nil {
		slog.Error("invalid configuration", "error", err)
		return err
	}
	otelRT, otelErr := observability.InitOTel(context.Background(), cfg.OTel)
	if otelErr != nil {
		slog.Warn("otel exporter initialization failed; continuing with stdout logs only", "error", otelErr)
	} else {
		defer otelRT.Shutdown(context.Background())
		if otelRT.LogHandler != nil {
			baseLogHandler = slog.NewMultiHandler(jsonHandler, otelRT.LogHandler)
		}
	}
	slog.SetDefault(slog.New(logging.NewRedactingHandler(logging.NewContextAttrsHandler(observability.NewSentryHandler(baseLogHandler)))))
	safe.SetPanicHandler(func(ctx context.Context, name string, recovered any, stack []byte) {
		observability.CapturePanic(recovered, map[string]string{"goroutine": name})
		slog.ErrorContext(ctx, "recovered goroutine panic",
			"goroutine", name,
			"panic", recovered,
			"stack", string(stack),
		)
	})

	// The Sentry transport is async; without a flush, events queued during the
	// final requests (or the shutdown itself) are dropped at exit.
	defer observability.Flush(sentryFlushTimeout)

	if loaded := config.LoadLocalAIKeys(); len(loaded) > 0 {
		slog.Info("local AI keys loaded from secrets dir", "dir", config.LocalSecretsDir(), "vars", loaded)
	}
	if err := cfg.Ops.Validate(); err != nil {
		slog.Error("invalid configuration", "error", err)
		return err
	}
	warnOnIncompleteEdgeTrust(cfg)

	addr := flag.String("addr", ":"+cfg.Port, "listen address, e.g. :8070")
	flag.Parse()

	// A closed terminal delivers SIGHUP to the foreground process. That used to
	// take the local API down and leave Learn on "Server unavailable". SIGINT
	// and SIGTERM still shut down (Ctrl+C, make backend-stop, Railway deploys).
	signal.Ignore(syscall.SIGHUP)

	// Root context — cancelled on SIGINT/SIGTERM to propagate graceful shutdown
	// to background workers (e.g. the content embedding worker).
	rootCtx, stopRoot := shutdownSignalContext()
	// Starts counting when it is first asked for, at the signal.
	// Shutdown runs after stopRoot() returns; the context expires once after the
	// budget so we intentionally retain cancel only until process exit.
	stopCtx := sync.OnceValue(func() context.Context {
		//nolint:gosec // G118: shutdown context lives until process exit.
		ctx, cancel := context.WithTimeout(context.Background(), shutdownBudget-sentryFlushTimeout)
		_ = cancel
		return ctx
	})
	var relayStop sync.WaitGroup

	var relay *collabrelay.Relay
	var relayPtr atomic.Pointer[collabrelay.Relay]
	var relayFatal atomic.Pointer[error]
	var outerWrap func(http.Handler) http.Handler
	var openOpts []app.OpenOption
	if collabrelay.Embedded() {
		// Straight to the child: /collab/* is proxied to the relay's root only.
		// The relay starts after app.Open finishes migrations/seeds so a failed
		// boot never spawns Hocuspocus or opens its Postgres pool early.
		openOpts = append(openOpts, app.WithCollabRelayRevokeURL(func() string {
			if r := relayPtr.Load(); r != nil {
				if upstream := r.Upstream(); upstream != "" {
					return "http://" + upstream + "/revoke"
				}
			}
			return ""
		}))
	}

	mediaCfg, mediaStore := mediahttp.NewStore()
	if mediaStore != nil {
		openOpts = append(openOpts, app.WithMediaStorage(mediaStore))
	}

	api, err := app.Open(rootCtx, cfg, openOpts...)
	defer func() {
		stopRoot()
		if api != nil {
			closeWithin(stopCtx(), api.Shutdown)
		}
		if relay != nil {
			shutCtx, cancel := context.WithTimeout(stopCtx(), relayShutdownTimeout)
			defer cancel()
			if shutErr := relay.Shutdown(shutCtx); shutErr != nil {
				slog.Error("collab relay shutdown", "error", shutErr)
			}
		}
		relayStop.Wait()
	}()
	if err != nil {
		slog.Error("app database initialization failed", "error", err)
		return err
	}
	if collabrelay.Embedded() {
		started, startErr := collabrelay.Start(
			rootCtx,
			listenPort(*addr, cfg.Port),
			collabrelay.WithFatalHandler(func(fatalErr error) {
				slog.Error("collab relay cannot be kept running; initiating graceful shutdown", "error", fatalErr)
				relayFatal.CompareAndSwap(nil, &fatalErr)
				stopRoot()
			}),
		)
		if startErr != nil {
			slog.Error("collab relay failed to start", "error", startErr)
			relay = collabrelay.Unhealthy(startErr)
		} else {
			relay = started
		}
		relayPtr.Store(relay)
		outerWrap = relay.Mount
	}
	if api != nil {
		api.BootstrapPlatformAdmin(rootCtx)
		api.BootstrapSeededTestUsers(rootCtx)
		api.StartBackgroundWorkers(rootCtx)
	} else {
		slog.Warn("database not configured; /api/* routes including /api/config/site are disabled and only /healthz and /readyz are served",
			"hint", "set DATABASE_URL in backend/.env and restart")
	}

	wsHub := hub.NewWithMaxRooms(cfg.MaxRooms)
	if cfg.Cache.RedisURL != "" {
		if hubGarnet, gErr := garnet.New(cfg.Cache.RedisURL); gErr != nil {
			slog.Warn("garnet hub relay disabled; invalid REDIS_URL", "error", gErr)
		} else if hubGarnet != nil {
			defer func() { _ = hubGarnet.Close() }()
			hostname, _ := os.Hostname()
			originID := fmt.Sprintf("%s-%d", hostname, os.Getpid())
			relay := hub.NewGarnetRelay(hubGarnet, originID, wsHub.BroadcastRemote)
			wsHub.AttachRelay(relay)
			safe.Go(rootCtx, "hub-garnet-relay", relay.Run)
		}
	}
	// Outermost, so the RED metrics time the whole stack and see the responses
	// the inner middlewares answer themselves. /metrics is served by the ops
	// listener below, never by this handler.
	handler := observability.NewHTTPMetrics(metrics.Default()).Middleware(
		httptransport.HandlerWithMedia(wsHub, api, cfg, outerWrap, mediaCfg, mediaStore))
	waitOps := startOpsListener(rootCtx, stopCtx, cfg.Ops, metrics.Default())
	defer waitOps()
	srv := newHTTPServer(*addr, handler)

	err = serve(rootCtx, stopCtx, srv, srv.ListenAndServe)
	wsHub.Close()
	if relay != nil {
		// Sequence child shutdown AFTER the HTTP server drains in-flight
		// HTTP/collab requests instead of terminating Hocuspocus at t=0.
		r := relay
		relay = nil
		safe.GoWG(stopCtx(), &relayStop, "collab-relay-shutdown", func(ctx context.Context) {
			ctx, cancel := context.WithTimeout(ctx, relayShutdownTimeout)
			defer cancel()
			if shutErr := r.Shutdown(ctx); shutErr != nil {
				slog.ErrorContext(ctx, "collab relay shutdown", "error", shutErr)
			}
		})
	}
	if err != nil {
		slog.Error("server error", "error", err)
		return err
	}
	if fatalErr := relayFatal.Load(); fatalErr != nil && *fatalErr != nil {
		return *fatalErr
	}

	return nil
}

// bootConfig loads the configuration once and refuses one this binary must
// not run with: config.Validate's production requirements, and an instance
// owner whose address is outside the configured staff domain.
func bootConfig() (config.Config, error) {
	cfg := config.Load()
	if cfg.PlatformAdmin.Domain != "" && identitykit.ConfiguredPlatformAdminEmail() == "" {
		return cfg, errors.New("invalid platform owner configuration: PLATFORM_ADMIN_EMAIL must match a valid PLATFORM_ADMIN_DOMAIN")
	}
	if err := cfg.Validate(); err != nil {
		return cfg, fmt.Errorf("invalid production configuration: %w", err)
	}
	return cfg, nil
}

// warnOnIncompleteEdgeTrust logs one loud warning when production starts without
// everything the client-IP resolver needs. It never fails the boot: the variable
// is set outside this repository, and a deploy that crash-loops the API over a
// missing one is a worse outage than the shared buckets it warns about.
// (TRUST_PROXY_HEADERS itself is still required by config.Validate.)
func warnOnIncompleteEdgeTrust(cfg config.Config) {
	gaps := cfg.EdgeTrustGaps()
	if len(gaps) == 0 {
		return
	}
	slog.Warn("production cannot read client IP addresses from the edge: "+
		"every request resolves to the proxy's own address, so ALL IP-keyed rate limits "+
		"(sign-in, sign-up, guest sessions, contact and feedback, token routes and the API budget) "+
		"share one bucket for the whole site, and Regional Access pricing falls back to Standard. "+
		"Set the missing variables on the API and send the same secret from the edge Worker.",
		"missing", strings.Join(gaps, ", "))
}

// shutdownSignalContext is cancelled by the first SIGINT or SIGTERM, which
// starts the drain. The handler is then released, so a second Ctrl+C takes the
// default action and ends a drain stuck behind a long request instead of being
// swallowed for up to httpDrainTimeout.
func shutdownSignalContext() (context.Context, context.CancelFunc) {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	context.AfterFunc(ctx, stop)
	return ctx, stop
}

// listenPort is the port the API actually binds, which -addr can move off
// PORT. The embedded relay calls back on it for live authorization.
func listenPort(addr, fallback string) string {
	if _, port, err := net.SplitHostPort(addr); err == nil && port != "" {
		return port
	}
	return fallback
}

func newHTTPServer(addr string, handler http.Handler) *http.Server {
	return &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		// Sized for a 2 MB JSON body on a slow link. Upload routes (voice jobs
		// allow ~50MB) extend their own read deadline per request in
		// internal/transport/http (uploadReadDeadline); a server-wide 5m let any
		// client trickle a body to any route and hold the connection that long.
		ReadTimeout: 60 * time.Second,
		// Bound slow response consumers without disrupting WebSockets (hijacked
		// connections are no longer governed by HTTP server timeouts).
		WriteTimeout: 5 * time.Minute,
		IdleTimeout:  120 * time.Second,
	}
}

// closeWithin runs stop and returns when it does or when ctx ends, so one step
// that ignores its deadline cannot use up the time left for the Sentry flush.
func closeWithin(ctx context.Context, stop func(context.Context)) {
	done := make(chan struct{})
	safe.GoFunc("app-shutdown", func() {
		defer close(done)
		stop(ctx)
	})
	select {
	case <-done:
	case <-ctx.Done():
		slog.ErrorContext(ctx, "shutdown budget spent before the app finished closing", "budget", shutdownBudget.String())
	}
}

// serve runs srv until it fails or ctx ends, then drains it for at most
// httpDrainTimeout of stopCtx.
func serve(ctx context.Context, stopCtx func() context.Context, srv *http.Server, listen func() error) error {
	errCh := make(chan error, 1)
	safe.Go(ctx, "http-server-listen", func(context.Context) {
		slog.InfoContext(ctx, "server listening", "addr", srv.Addr)
		errCh <- listen()
	})

	select {
	case err := <-errCh:
		if err == nil || errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
	}

	slog.InfoContext(ctx, "server shutting down")
	// Above every per-route budget in internal/transport/http/server.go
	// (storageRouteTimeout=75s is the longest) so Shutdown's request-drain
	// window can never be shorter than a route we deliberately allow to run
	// that long. Railway sends SIGTERM on every deploy; a shorter budget here
	// hard-kills (os.Exit(1) below, via the returned error) whatever was
	// mid-upload or mid-import at that instant instead of letting it finish.
	shutCtx, cancel := context.WithTimeout(stopCtx(), httpDrainTimeout)
	defer cancel()
	if err := srv.Shutdown(shutCtx); err != nil {
		return fmt.Errorf("shutdown server: %w", err)
	}

	err := <-errCh
	if err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
