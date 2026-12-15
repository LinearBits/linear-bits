package observability

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"testing"
	"time"
)

func TestEventBudgetHourlySliceAndDailyCap(t *testing.T) {
	b := newEventBudget("warning", 8) // 2 per hour, 8 per day
	start := time.Date(2026, 11, 16, 0, 0, 0, 0, time.UTC)
	allowed := 0
	for h := 0; h < 24; h++ {
		for i := 0; i < 5; i++ {
			if b.allow(start.Add(time.Duration(h)*time.Hour + time.Duration(i)*time.Minute)) {
				allowed++
			}
		}
		if h == 0 && allowed != 2 {
			t.Fatalf("first hour allowed %d, want the hourly slice 2", allowed)
		}
	}
	if allowed != 8 {
		t.Fatalf("day allowed %d, want the daily cap 8", allowed)
	}
	if !b.allow(start.Add(24 * time.Hour)) {
		t.Fatal("a new day must refill the budget")
	}
}

func TestZeroBudgetIsUnlimited(t *testing.T) {
	b := newEventBudget("error", 0)
	for i := 0; i < 1000; i++ {
		if !b.allow(time.Now()) {
			t.Fatalf("event %d refused by an unlimited budget", i)
		}
	}
}

func TestBudgetEnvOverride(t *testing.T) {
	t.Setenv("SENTRY_WARN_BUDGET_PER_DAY", "400")
	if b := budgetFromEnv("warning", "SENTRY_WARN_BUDGET_PER_DAY", 24); b.perDay != 400 || b.perHour != 100 {
		t.Fatalf("override = %d/day %d/hour, want 400/100", b.perDay, b.perHour)
	}
	t.Setenv("SENTRY_WARN_BUDGET_PER_DAY", "lots")
	if b := budgetFromEnv("warning", "SENTRY_WARN_BUDGET_PER_DAY", 24); b.perDay != 24 {
		t.Fatalf("invalid override kept %d, want default 24", b.perDay)
	}
}

func TestDistinctWarningsStopAtTheBudget(t *testing.T) {
	calls := enableWithSink(t)
	logger := slog.New(NewSentryHandler(slog.NewJSONHandler(io.Discard, nil)))
	hourly := defaultWarnBudgetPerDay / budgetHourlySlices
	// Distinct messages slip past the per-message throttle; the budget still caps them.
	for i := 0; i < hourly+10; i++ {
		logger.Warn(fmt.Sprintf("jobs: board %d failed", i), "error", errors.New("HTTP 403"))
	}
	if len(*calls) != hourly {
		t.Fatalf("warning captures = %d, want the hourly slice %d", len(*calls), hourly)
	}
	// Errors draw from their own budget, so a warning flood cannot starve them.
	logger.Error("billing: webhook handler failed", "error", errors.New("boom"))
	if len(*calls) != hourly+1 {
		t.Fatalf("error after warning flood not captured: %d calls", len(*calls))
	}
}

func TestPanicsAreNeverBudgeted(t *testing.T) {
	calls := enableWithSink(t)
	for i := 0; i < defaultErrorBudgetPerDay; i++ {
		captureSlogException(fmt.Errorf("e%d", i), nil, nil)
	}
	before := len(*calls)
	CapturePanic("nil map write", nil)
	if len(*calls) != before+1 {
		t.Fatal("panic was dropped by the error budget")
	}
}
