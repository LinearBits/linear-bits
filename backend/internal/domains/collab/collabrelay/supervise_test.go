package collabrelay

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"testing"
	"time"
)

// fakeUpstream stands in for a listening Hocuspocus: it answers /healthz and
// names itself on the proxied path, so a test can tell which child is served.
func fakeUpstream(t *testing.T, name string) string {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/healthz" {
			w.WriteHeader(http.StatusOK)
			return
		}
		_, _ = io.WriteString(w, name)
	}))
	t.Cleanup(srv.Close)
	return strings.TrimPrefix(srv.URL, "http://")
}

// fakeChild runs a real process in place of node server.mjs.
func fakeChild(t *testing.T, upstream string, script string) *child {
	t.Helper()
	cmd := exec.Command("sh", "-c", script)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	c, err := startChild(cmd, upstream)
	if err != nil {
		t.Fatalf("start fake child: %v", err)
	}
	t.Cleanup(func() {
		_ = cmd.Process.Kill()
		<-c.done
	})
	return c
}

// superviseFake wires a relay to spawn and starts supervising its first child.
// gaveUp receives the error if the supervisor stops trying.
func superviseFake(t *testing.T, spawn func() (*child, error), tune func(*Relay)) (*Relay, *child, chan error) {
	t.Helper()
	relay := newSupervised(spawn)
	relay.restartBase = time.Millisecond
	relay.restartMax = 4 * time.Millisecond
	gaveUp := make(chan error, 1)
	relay.giveUp = func(err error) { gaveUp <- err }
	if tune != nil {
		tune(relay)
	}
	first, err := spawn()
	if err != nil {
		t.Fatalf("first spawn: %v", err)
	}
	if !relay.adopt(first) {
		t.Fatal("a new relay refused its first child")
	}
	go relay.supervise(first)
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = relay.Shutdown(ctx)
	})
	return relay, first, gaveUp
}

func eventually(t *testing.T, what string, ok func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if ok() {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func collabBody(t *testing.T, h http.Handler) (int, string) {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/collab", nil))
	return rec.Code, rec.Body.String()
}

func TestSuperviseRestartsACrashedChildOnItsNewPort(t *testing.T) {
	upstreams := []string{fakeUpstream(t, "first"), fakeUpstream(t, "second")}
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		n := int(spawns.Add(1)) - 1
		if n >= len(upstreams) {
			return nil, errors.New("unexpected extra spawn")
		}
		return fakeChild(t, upstreams[n], "sleep 60"), nil
	}
	relay, first, gaveUp := superviseFake(t, spawn, nil)
	handler := relay.Mount(http.NotFoundHandler())

	if code, body := collabBody(t, handler); code != http.StatusOK || body != "first" {
		t.Fatalf("before the crash /collab = %d %q, want the first child", code, body)
	}

	// An OOM kill: the child dies without Shutdown having asked.
	if err := first.cmd.Process.Kill(); err != nil {
		t.Fatalf("kill: %v", err)
	}

	eventually(t, "the proxy to follow the restarted child", func() bool {
		return relay.Upstream() == upstreams[1]
	})
	if code, body := collabBody(t, handler); code != http.StatusOK || body != "second" {
		t.Fatalf("after the restart /collab = %d %q, want the second child", code, body)
	}
	if err := relay.Healthy(context.Background()); err != nil {
		t.Fatalf("restarted relay is not healthy: %v", err)
	}
	if got := spawns.Load(); got != 2 {
		t.Fatalf("spawns = %d, want the first child and one restart", got)
	}
	select {
	case err := <-gaveUp:
		t.Fatalf("supervisor gave up after one crash: %v", err)
	default:
	}
}

func TestReadyzAndCollabFailWhileTheChildIsDown(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	release := make(chan struct{})
	var once sync.Once
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		if spawns.Add(1) > 1 {
			// Hold the restart open so the gap between crash and restart is observable.
			<-release
		}
		return fakeChild(t, upstream, "sleep 60"), nil
	}
	relay, first, _ := superviseFake(t, spawn, nil)
	t.Cleanup(func() { once.Do(func() { close(release) }) })
	handler := relay.Mount(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	_ = first.cmd.Process.Kill()
	eventually(t, "the dead child to be released", func() bool { return relay.Upstream() == "" })

	if code, _ := collabBody(t, handler); code != http.StatusBadGateway {
		t.Fatalf("/collab while down = %d, want 502", code)
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/readyz", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("/readyz while down = %d, want 503", rec.Code)
	}

	once.Do(func() { close(release) })
	eventually(t, "readiness to return with the restarted child", func() bool {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/readyz", nil))
		return rec.Code == http.StatusOK
	})
}

func TestShutdownStopsTheChildCleanlyAndDoesNotRestartIt(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		spawns.Add(1)
		// Exits 0 on SIGTERM, the way the relay does after flushing documents.
		return fakeChild(t, upstream, "trap 'kill $!; exit 0' TERM; sleep 60 & wait"), nil
	}
	relay, first, gaveUp := superviseFake(t, spawn, nil)
	// Let the shell install its trap before it is signalled.
	time.Sleep(100 * time.Millisecond)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := relay.Shutdown(ctx); err != nil {
		t.Fatalf("shutdown: %v", err)
	}
	if !first.exited() {
		t.Fatal("shutdown returned before the child exited")
	}
	if first.waitErr != nil {
		t.Fatalf("child was not allowed to exit on SIGTERM: %v", first.waitErr)
	}
	select {
	case <-relay.supervised:
	default:
		t.Fatal("shutdown returned while the supervisor was still running")
	}

	// Well past the restart backoff: a requested stop must not be answered with a restart.
	time.Sleep(50 * time.Millisecond)
	if got := spawns.Load(); got != 1 {
		t.Fatalf("spawns = %d after shutdown, want only the first child", got)
	}
	select {
	case err := <-gaveUp:
		t.Fatalf("shutdown was treated as a failure: %v", err)
	default:
	}
	// A second call returns the first result instead of signalling again.
	if err := relay.Shutdown(ctx); err != nil {
		t.Fatalf("second shutdown: %v", err)
	}
}

func TestShutdownDuringABackoffCancelsTheRestart(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		spawns.Add(1)
		return fakeChild(t, upstream, "sleep 60"), nil
	}
	relay, first, _ := superviseFake(t, spawn, func(r *Relay) {
		r.restartBase = time.Hour
		r.restartMax = time.Hour
	})

	_ = first.cmd.Process.Kill()
	eventually(t, "the dead child to be released", func() bool { return relay.Upstream() == "" })

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := relay.Shutdown(ctx); err != nil {
		t.Fatalf("shutdown while waiting to restart: %v", err)
	}
	if got := spawns.Load(); got != 1 {
		t.Fatalf("spawns = %d, want no restart once shutdown began", got)
	}
}

func TestSuperviseGivesUpAfterConsecutiveFastFailures(t *testing.T) {
	upstream := fakeUpstream(t, "never-used")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		spawns.Add(1)
		return fakeChild(t, upstream, "exit 7"), nil
	}
	relay, _, gaveUp := superviseFake(t, spawn, func(r *Relay) { r.maxFailures = 3 })

	select {
	case err := <-gaveUp:
		if err == nil || !strings.Contains(err.Error(), "3 times in a row") {
			t.Fatalf("give-up error = %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("supervisor never gave up on a child that dies at once")
	}
	// The first child and two restarts each died at once; no fourth is tried.
	if got := spawns.Load(); got != 3 {
		t.Fatalf("spawns = %d, want 3", got)
	}
	if err := relay.Healthy(context.Background()); err == nil {
		t.Fatal("a relay that was given up on must not report healthy")
	}
	if code, _ := collabBody(t, relay.Mount(http.NotFoundHandler())); code != http.StatusBadGateway {
		t.Fatalf("/collab after giving up = %d, want 502", code)
	}
}

func TestSuperviseCountsAFailedRestartAsAFailure(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		if spawns.Add(1) == 1 {
			return fakeChild(t, upstream, "sleep 60"), nil
		}
		return nil, errors.New("node is gone")
	}
	_, first, gaveUp := superviseFake(t, spawn, func(r *Relay) { r.maxFailures = 3 })

	_ = first.cmd.Process.Kill()
	select {
	case err := <-gaveUp:
		if err == nil {
			t.Fatal("expected supervisor give-up error")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("supervisor kept retrying a child that cannot be started")
	}
	// One crash, then two launches that failed outright.
	if got := spawns.Load(); got != 3 {
		t.Fatalf("spawns = %d, want 3", got)
	}
}

func TestSuperviseForgivesFailuresAfterAStableRun(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		spawns.Add(1)
		// Outlives stableRun below, then crashes: a relay that falls over now
		// and then, not one that cannot start.
		return fakeChild(t, upstream, "sleep 0.1; exit 1"), nil
	}
	_, _, gaveUp := superviseFake(t, spawn, func(r *Relay) {
		r.maxFailures = 2
		r.stableRun = 20 * time.Millisecond
	})

	eventually(t, "more restarts than the fast-failure limit", func() bool { return spawns.Load() >= 5 })
	select {
	case err := <-gaveUp:
		t.Fatalf("gave up on a child that keeps running for a while: %v", err)
	default:
	}
}

func TestRestartDelayDoublesUpToTheCap(t *testing.T) {
	base, limit := 500*time.Millisecond, 30*time.Second
	cases := []struct {
		failures int
		want     time.Duration
	}{
		{1, 500 * time.Millisecond},
		{2, time.Second},
		{3, 2 * time.Second},
		{4, 4 * time.Second},
		{7, 30 * time.Second},
		{60, 30 * time.Second},
	}
	for _, tc := range cases {
		if got := restartDelay(tc.failures, base, limit); got != tc.want {
			t.Errorf("restartDelay(%d) = %v, want %v", tc.failures, got, tc.want)
		}
	}
}

func TestGiveUpReportsTheLastRestartFailure(t *testing.T) {
	upstream := fakeUpstream(t, "only")
	spawnErr := errors.New("reserve port: boom")
	var spawns atomic.Int32
	spawn := func() (*child, error) {
		if spawns.Add(1) == 1 {
			return fakeChild(t, upstream, "exit 0"), nil
		}
		return nil, spawnErr
	}
	_, _, gaveUp := superviseFake(t, spawn, func(r *Relay) { r.maxFailures = 3 })
	select {
	case err := <-gaveUp:
		if !errors.Is(err, spawnErr) {
			t.Fatalf("giveUp err = %v, want it to wrap the last spawn failure", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("supervisor never gave up")
	}
}

func TestWaitUntilListeningReportsTheExit(t *testing.T) {
	c := fakeChild(t, "127.0.0.1:1", "exit 3")
	<-c.done
	err := waitUntilListening(context.Background(), c, time.Second)
	var exitErr *exec.ExitError
	if !errors.As(err, &exitErr) || exitErr.ExitCode() != 3 {
		t.Fatalf("err = %v, want the child's exit status", err)
	}
}

func TestWaitUntilListeningFailsWhenBootDeadlineExpires(t *testing.T) {
	c := fakeChild(t, "127.0.0.1:1", "sleep 60")
	err := waitUntilListening(context.Background(), c, 60*time.Millisecond)
	if err == nil || !strings.Contains(err.Error(), "boot deadline") {
		t.Fatalf("waitUntilListening err = %v, want boot deadline failure", err)
	}
}
