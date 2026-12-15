package main

import (
	"errors"
	"os"
	"os/exec"
	"syscall"
	"testing"
	"time"
)

// TestSecondInterruptEndsTheDrain runs a child process that takes one SIGINT
// (starting the drain) and then a second one, which must kill it rather than be
// swallowed while the drain waits.
func TestSecondInterruptEndsTheDrain(t *testing.T) {
	if os.Getenv("BACKEND_SIGNAL_CHILD") == "1" {
		ctx, stop := shutdownSignalContext()
		defer stop()
		_ = syscall.Kill(os.Getpid(), syscall.SIGINT)
		<-ctx.Done()
		deadline := time.Now().Add(2 * time.Second)
		for time.Now().Before(deadline) {
			_ = syscall.Kill(os.Getpid(), syscall.SIGINT)
			time.Sleep(50 * time.Millisecond)
		}
		os.Exit(0)
	}

	cmd := exec.Command(os.Args[0], "-test.run=^TestSecondInterruptEndsTheDrain$")
	cmd.Env = append(os.Environ(), "BACKEND_SIGNAL_CHILD=1")
	err := cmd.Run()
	var exitErr *exec.ExitError
	if !errors.As(err, &exitErr) {
		t.Fatalf("child survived a second SIGINT (err=%v)", err)
	}
	status, ok := exitErr.Sys().(syscall.WaitStatus)
	if !ok || !status.Signaled() || status.Signal() != syscall.SIGINT {
		t.Fatalf("child exit = %v, want killed by SIGINT", err)
	}
}
