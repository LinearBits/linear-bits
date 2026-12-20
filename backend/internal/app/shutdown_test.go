package app

import (
	"context"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

func TestTimeWithin(t *testing.T) {
	if got := timeWithin(context.Background(), time.Minute); got != time.Minute {
		t.Fatalf("no deadline: %s", got)
	}
	short, cancel := context.WithTimeout(t.Context(), time.Second)
	defer cancel()
	if got := timeWithin(short, time.Minute); got > time.Second || got <= 0 {
		t.Fatalf("one second left of a minute: %s", got)
	}
	spent, cancelSpent := context.WithTimeout(t.Context(), -time.Second)
	defer cancelSpent()
	if got := timeWithin(spent, time.Minute); got != 0 {
		t.Fatalf("deadline passed: %s", got)
	}
}

// With the budget nearly spent, stuck work gets what is left rather than its
// own full timeout.
func TestShutdownGivesEachStepOnlyTheTimeLeft(t *testing.T) {
	release := make(chan struct{})
	defer close(release)
	svc := &Service{events: domainevents.New(domainevents.Options{})}
	svc.runWorker(t.Context(), "stuck", func(context.Context) { <-release })

	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
	defer cancel()
	start := time.Now()
	svc.Shutdown(ctx)
	if took := time.Since(start); took >= WorkerDrainTimeout {
		t.Fatalf("Shutdown took %s with 100ms left", took)
	}
}
