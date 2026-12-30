package observability

import (
	"log/slog"
	"strconv"
	"sync"
	"time"

	sentry "github.com/getsentry/sentry-go"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Sentry's plan meters errors per month for the whole org: every replica, the
// hub and the development environment share it (Developer plan: 5,000). On
// 2026-11-11 a few repeating warnings spent all of it and every later event,
// real crashes included, was dropped for two weeks. The per-message throttle
// bounds one signature; these per-process budgets bound all of them. A day cap
// keeps the month intact and an hourly slice of it keeps one bad hour from
// spending the day. Panics are never budgeted.
//
// SENTRY_WARN_BUDGET_PER_DAY / SENTRY_ERROR_BUDGET_PER_DAY override the caps
// (0 = unlimited) when the plan grows.
const (
	defaultWarnBudgetPerDay  = 24
	defaultErrorBudgetPerDay = 72
	budgetHourlySlices       = 4 // an hour may spend up to a quarter of the day
)

type eventBudget struct {
	mu      sync.Mutex
	name    string
	perDay  int
	perHour int
	day     time.Time
	hour    time.Time
	dayUsed int
	hrUsed  int
	dropped int
}

func newEventBudget(name string, perDay int) *eventBudget {
	b := &eventBudget{name: name, perDay: perDay}
	if perDay > 0 {
		b.perHour = max(1, perDay/budgetHourlySlices)
	}
	return b
}

func budgetFromEnv(name, key string, fallback int) *eventBudget {
	if config.Bool("SENTRY_BUDGET_UNLIMITED", false) {
		return newEventBudget(name, 0)
	}
	if raw := config.String(key); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n >= 0 {
			return newEventBudget(name, n)
		}
	}
	return newEventBudget(name, fallback)
}

var (
	sentryWarnBudget  = budgetFromEnv("warning", "SENTRY_WARN_BUDGET_PER_DAY", defaultWarnBudgetPerDay)
	sentryErrorBudget = budgetFromEnv("error", "SENTRY_ERROR_BUDGET_PER_DAY", defaultErrorBudgetPerDay)
)

// allow spends one event. The first refusal in a day writes one stdout line
// (never Sentry), and the next day reports how many the last one dropped.
func (b *eventBudget) allow(now time.Time) bool {
	if b.perDay <= 0 {
		return true
	}
	b.mu.Lock()
	var spentNow bool
	var droppedLast int
	if b.day.IsZero() || now.Sub(b.day) >= 24*time.Hour {
		droppedLast = b.dropped
		b.day, b.dayUsed, b.dropped = now, 0, 0
	}
	if b.hour.IsZero() || now.Sub(b.hour) >= time.Hour {
		b.hour, b.hrUsed = now, 0
	}
	ok := b.dayUsed < b.perDay && b.hrUsed < b.perHour
	if ok {
		b.dayUsed++
		b.hrUsed++
	} else {
		b.dropped++
		spentNow = b.dropped == 1
	}
	name, perDay, perHour := b.name, b.perDay, b.perHour
	b.mu.Unlock()

	// Info level: the Sentry handler never forwards it, so this cannot recurse.
	if droppedLast > 0 {
		slog.Info("sentry: budget day closed with events dropped",
			"kind", name, "dropped", droppedLast, "per_day", perDay)
	}
	if spentNow {
		slog.Info("sentry: budget spent; further events stay in logs only",
			"kind", name, "per_day", perDay, "per_hour", perHour)
	}
	return ok
}

func budgetFor(level sentry.Level) *eventBudget {
	switch level {
	case sentry.LevelError, sentry.LevelFatal:
		return sentryErrorBudget
	case sentry.LevelWarning:
		return sentryWarnBudget
	default:
		return nil // opt-in Info is rare and deliberate
	}
}

func budgetAllows(level sentry.Level) bool {
	b := budgetFor(level)
	return b == nil || b.allow(time.Now())
}
