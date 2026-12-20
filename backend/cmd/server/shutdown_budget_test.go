package main

import (
	"context"
	"net"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

// railwayDrain is drainingSeconds in the maintainers' Railway config, which is
// in another repository: after it the platform sends SIGKILL.
const railwayDrain = 100 * time.Second

func TestShutdownBudgetFitsRailwayDrain(t *testing.T) {
	if shutdownBudget >= railwayDrain {
		t.Fatalf("shutdownBudget = %s, must be under Railway's %s drain", shutdownBudget, railwayDrain)
	}
	left := shutdownBudget - httpDrainTimeout - sentryFlushTimeout
	if need := app.EventDrainTimeout + domainevents.CancelGrace + app.WorkerDrainTimeout; left < need {
		t.Fatalf("a full HTTP drain leaves %s, less than the %s the event and worker drains take", left, need)
	}
	if child := relayChildShutdownTimeout(t); child >= min(left, relayShutdownTimeout) {
		t.Fatalf("the relay child shuts down within %s, but is killed after %s", child, min(left, relayShutdownTimeout))
	}
}

func relayChildShutdownTimeout(t *testing.T) time.Duration {
	t.Helper()
	src, err := os.ReadFile("../../../linear-services/hocuspocus/shutdown.mjs")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`const DEFAULT_TOTAL_TIMEOUT_MS = ([0-9_]+);`).FindSubmatch(src)
	if m == nil {
		t.Fatal("DEFAULT_TOTAL_TIMEOUT_MS not found in shutdown.mjs")
	}
	ms, err := strconv.Atoi(strings.ReplaceAll(string(m[1]), "_", ""))
	if err != nil {
		t.Fatal(err)
	}
	return time.Duration(ms) * time.Millisecond
}

func TestServeDrainsForNoLongerThanTheShutdownBudget(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	started, release := make(chan struct{}), make(chan struct{})
	defer close(release)
	srv := newHTTPServer(listener.Addr().String(), http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		close(started)
		<-release
	}))
	go func() {
		if resp, err := http.Get("http://" + listener.Addr().String()); err == nil {
			_ = resp.Body.Close()
		}
	}()

	ctx, cancel := context.WithCancel(t.Context())
	stopCtx, stopCancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer stopCancel()
	asked := make(chan struct{})
	served := make(chan error, 1)
	go func() {
		served <- serve(ctx, func() context.Context {
			close(asked)
			return stopCtx
		}, srv, func() error { return srv.Serve(listener) })
	}()
	<-started
	select {
	case <-asked:
		t.Fatal("the shutdown budget started before the signal")
	default:
	}
	cancel()
	<-asked
	stopCancel()
	select {
	case err := <-served:
		if err == nil {
			t.Fatal("a drain cut short by the budget reported success")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("serve kept draining after the shutdown budget ended")
	}
}

func TestCloseWithinLeavesAStepThatIgnoresItsDeadline(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Millisecond)
	defer cancel()
	release := make(chan struct{})
	defer close(release)
	returned := make(chan struct{})
	go func() {
		closeWithin(ctx, func(context.Context) { <-release })
		close(returned)
	}()
	select {
	case <-returned:
	case <-time.After(5 * time.Second):
		t.Fatal("closeWithin waited past its deadline")
	}
}
