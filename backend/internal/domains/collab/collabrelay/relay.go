// Package collabrelay runs the existing Hocuspocus server as a child of the Pad
// API and exposes it at /collab. Embedded mode is off unless
// COLLAB_RELAY_EMBEDDED is true, so a deploy does not start a second writer
// beside the standalone linear-pad-hocuspocus service.
package collabrelay

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/safe"
)

const (
	healthTimeout = 2 * time.Second
	healthCache   = 2 * time.Second
	bootTimeout   = 15 * time.Second
)

// Embedded reports whether this process should start the relay.
func Embedded() bool {
	return config.Enabled("COLLAB_RELAY_EMBEDDED")
}

// Restart policy for a child that exits without being asked to. A crash or an
// OOM kill is restarted with capped exponential backoff; a child that keeps
// dying before it has run for stableRun is not going to recover on its own, so
// after maxFastFailures in a row the API process exits non-zero and the
// platform restarts both.
const (
	restartBaseDelay = 500 * time.Millisecond
	restartMaxDelay  = 30 * time.Second
	stableRun        = time.Minute
	maxFastFailures  = 5
)

// child is one run of the Hocuspocus process.
type child struct {
	upstream string
	cmd      *exec.Cmd
	done     chan struct{}
	started  time.Time
	waitErr  error
}

// startChild starts cmd and watches it; done closes once it has exited.
func startChild(cmd *exec.Cmd, upstream string) (*child, error) {
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	c := &child{upstream: upstream, cmd: cmd, done: make(chan struct{}), started: time.Now()}
	safe.GoFunc("collabrelay.child_wait", func() {
		defer close(c.done)
		c.waitErr = cmd.Wait()
	})
	return c, nil
}

func (c *child) exited() bool {
	select {
	case <-c.done:
		return true
	default:
		return false
	}
}

// terminate sends SIGTERM so the child can flush documents, then waits. It
// kills the child only when ctx runs out first.
// The child runs in its own process group, so both signals go to the whole
// group: anything node spawned must not outlive it holding the relay port.
func (c *child) terminate(ctx context.Context) error {
	c.signal(syscall.SIGTERM)
	select {
	case <-c.done:
		c.signal(syscall.SIGKILL) // reap any stragglers left in the group
		return nil
	case <-ctx.Done():
		c.signal(syscall.SIGKILL)
		<-c.done
		return ctx.Err()
	}
}

func (c *child) signal(sig syscall.Signal) {
	if c.cmd.Process == nil {
		return
	}
	if attr := c.cmd.SysProcAttr; attr != nil && attr.Setpgid {
		if err := syscall.Kill(-c.cmd.Process.Pid, sig); err == nil || errors.Is(err, syscall.ESRCH) {
			return
		}
	}
	if sig == syscall.SIGKILL {
		_ = c.cmd.Process.Kill()
		return
	}
	_ = c.cmd.Process.Signal(sig)
}

// Relay is the supervised Hocuspocus child, or a stand-in that fails readiness
// when the child could not start.
type Relay struct {
	fail error

	// spawn launches one child on a fresh loopback port. giveUp is called when
	// the child cannot be kept running; it does not return in production.
	spawn  func() (*child, error)
	giveUp func(error)

	restartBase time.Duration
	restartMax  time.Duration
	stableRun   time.Duration
	maxFailures int

	stopCh        chan struct{}
	cancelRestart context.CancelFunc
	supervised    chan struct{}

	// mu guards the current child and what is served from it. upstream and
	// proxy are empty between a crash and the restart that replaces them.
	mu        sync.Mutex
	upstream  string
	proxy     http.Handler
	child     *child
	stopping  bool
	checked   time.Time
	healthErr error
	check     *healthCheck

	stopOnce sync.Once
	stopErr  error
}

type healthCheck struct {
	done chan struct{}
	err  error
}

var errRelayStopped = errors.New("collab relay stopped")

// Unhealthy is a relay that never started. /readyz fails and /collab returns
// 502 until the process is restarted.
func Unhealthy(err error) *Relay {
	if err == nil {
		err = errors.New("collab relay unavailable")
	}
	return &Relay{fail: err}
}

// StartOption configures how Start supervises the collab relay child.
type StartOption func(*Relay)

// WithFatalHandler replaces the default os.Exit(1) when the child exceeds
// maxFastFailures, allowing the caller to trigger a graceful shutdown instead.
func WithFatalHandler(fn func(error)) StartOption {
	return func(r *Relay) {
		if fn != nil {
			r.giveUp = fn
		}
	}
}

// Start launches node server.mjs on 127.0.0.1 and waits until it accepts
// health checks or exits. apiPort is the Pad API port the child calls for
// live authorization. The child is restarted if it exits later; see supervise.
func Start(ctx context.Context, apiPort string, opts ...StartOption) (*Relay, error) {
	apiPort = strings.TrimPrefix(strings.TrimSpace(apiPort), ":")
	if apiPort == "" {
		return nil, errors.New("collab relay: api port is empty")
	}
	dir, err := serverDir()
	if err != nil {
		return nil, err
	}
	node, err := exec.LookPath("node")
	if err != nil {
		return nil, fmt.Errorf("collab relay: node is not on PATH: %w", err)
	}
	// A port is reserved per launch, so a restarted child never waits on the
	// one its predecessor may still hold.
	launch := func(ctx context.Context) (*child, error) {
		var lc net.ListenConfig
		ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
		if err != nil {
			return nil, fmt.Errorf("collab relay: reserve port: %w", err)
		}
		port := ln.Addr().(*net.TCPAddr).Port
		if err := ln.Close(); err != nil {
			return nil, fmt.Errorf("collab relay: release port: %w", err)
		}
		relayPort := strconv.Itoa(port)

		cmd := exec.CommandContext(ctx, node, "server.mjs")
		cmd.Dir = dir
		cmd.Env = childEnv(apiPort, relayPort)
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
		c, err := startChild(cmd, net.JoinHostPort("127.0.0.1", relayPort))
		if err != nil {
			return nil, fmt.Errorf("collab relay: start: %w", err)
		}
		if err := waitUntilListening(ctx, c, bootTimeout); err != nil {
			stopCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = c.terminate(stopCtx)
			return nil, err
		}
		return c, nil
	}

	// ctx is cancelled at SIGTERM, before the HTTP drain that the relay keeps
	// serving. Derive a dedicated restart context cancelled when Shutdown begins
	// so neither the initial child nor restarts are killed during drain without
	// hanging Shutdown if a launch is in flight.
	restartCtx, cancelRestart := context.WithCancel(context.WithoutCancel(ctx))
	first, err := launch(restartCtx)
	if err != nil {
		cancelRestart()
		return nil, err
	}
	relay := newSupervised(func() (*child, error) { return launch(restartCtx) })
	relay.cancelRestart = cancelRestart
	for _, opt := range opts {
		if opt != nil {
			opt(relay)
		}
	}
	relay.adopt(first)

	if err := relay.Healthy(ctx); err != nil {
		slog.WarnContext(ctx, "collab relay started but is not healthy yet", "addr", first.upstream, "error", err)
	} else {
		slog.InfoContext(ctx, "collab relay listening", "addr", first.upstream, "dir", dir)
	}
	safe.GoFunc("collabrelay.supervise", func() {
		relay.supervise(first)
	})
	return relay, nil
}

func newSupervised(spawn func() (*child, error)) *Relay {
	return &Relay{
		spawn: spawn,
		giveUp: func(err error) {
			// Exiting is the recovery: the platform restarts the service when
			// the API process dies, and it never does for the child alone.
			slog.Error("collab relay cannot be kept running; exiting so the platform restarts the service", "error", err)
			os.Exit(1)
		},
		restartBase: restartBaseDelay,
		restartMax:  restartMaxDelay,
		stableRun:   stableRun,
		maxFailures: maxFastFailures,
		stopCh:      make(chan struct{}),
		supervised:  make(chan struct{}),
	}
}

// adopt makes c the child that /collab and /readyz are served from. It
// reports false, leaving c to the caller, when shutdown has already begun.
func (r *Relay) adopt(c *child) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.stopping {
		return false
	}
	r.child = c
	r.upstream = c.upstream
	r.proxy = newProxy(c.upstream)
	r.checked = time.Time{}
	r.healthErr = nil
	r.check = nil
	return true
}

// release drops c once it has exited: /collab answers 502 and /readyz 503
// until a replacement is adopted.
func (r *Relay) release(c *child) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.child != c {
		return
	}
	r.child = nil
	r.upstream = ""
	r.proxy = nil
	r.checked = time.Time{}
	r.healthErr = nil
	r.check = nil
}

func (r *Relay) isStopping() bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.stopping
}

// restartDelay is the wait before the restart that follows the nth
// consecutive failure (n from 1): base, 2*base, 4*base … capped at limit.
func restartDelay(failures int, base, limit time.Duration) time.Duration {
	delay := base
	for i := 1; i < failures && delay < limit; i++ {
		delay *= 2
	}
	if delay > limit {
		return limit
	}
	return delay
}

// supervise restarts the child whenever it exits without Shutdown having asked
// for it. It returns when Shutdown begins or after giving up.
func (r *Relay) supervise(cur *child) {
	defer close(r.supervised)
	failures := 0
	for {
		select {
		case <-cur.done:
		case <-r.stopCh:
			return
		}
		if r.isStopping() {
			return
		}
		ran := time.Since(cur.started)
		if ran >= r.stableRun {
			failures = 0
		}
		failures++
		r.release(cur)
		slog.Error("collab relay exited unexpectedly",
			"addr", cur.upstream, "error", cur.waitErr, "ran", ran.Round(time.Millisecond), "consecutive_failures", failures)

		last := exitError(cur.waitErr)
		for {
			if failures >= r.maxFailures {
				r.giveUp(fmt.Errorf("collab relay failed %d times in a row, last: %w", failures, last))
				return
			}
			delay := restartDelay(failures, r.restartBase, r.restartMax)
			slog.Warn("collab relay restarting", "in", delay, "attempt", failures)
			timer := time.NewTimer(delay)
			select {
			case <-timer.C:
			case <-r.stopCh:
				timer.Stop()
				return
			}
			next, err := r.spawn()
			if err != nil {
				failures++
				last = err
				slog.Error("collab relay restart failed", "error", err, "consecutive_failures", failures)
				continue
			}
			if !r.adopt(next) {
				// Shutdown began while the replacement was starting.
				stopCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				_ = next.terminate(stopCtx)
				cancel()
				return
			}
			slog.Info("collab relay restarted", "addr", next.upstream, "attempt", failures)
			cur = next
			break
		}
	}
}

// exitError names a child exit. cmd.Wait reports a clean exit as nil, which is
// still unexpected while supervised.
func exitError(waitErr error) error {
	if waitErr == nil {
		return errors.New("exited with status 0")
	}
	return waitErr
}
