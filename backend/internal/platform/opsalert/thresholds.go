package opsalert

import (
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// Thresholds are the lines the worker and the daily report both draw. They
// live here so platformReportOverallStatus and the live alert can never
// disagree about what "backlog" means.
type Thresholds struct {
	// FiveXXPerMinute is the number of 5xx answers in one worker tick, on one
	// replica, that counts as the API being down. OPS_ALERT_5XX_PER_MINUTE,
	// default 20, divided across OPS_ALERT_REPLICAS.
	FiveXXPerMinute int
	// ProbeStrikes is how many consecutive failed probes fire. Three, so one
	// slow deploy or one dropped packet does not page.
	ProbeStrikes int
	// WebhookBacklog is how long a Stripe webhook may sit unprocessed before
	// it is a backlog rather than in flight.
	WebhookBacklog time.Duration
}

// DefaultThresholds are the values the plan fixed.
func DefaultThresholds() Thresholds {
	return Thresholds{FiveXXPerMinute: 20, ProbeStrikes: 3, WebhookBacklog: 15 * time.Minute}
}

// ThresholdsFromEnv overlays OPS_ALERT_5XX_PER_MINUTE on the defaults, then
// shares it across OPS_ALERT_REPLICAS (default 1). Each replica counts only
// its own answers, so three replicas at 15 a minute never reached 20 alone.
// When the fleet answers the threshold, at least one of N replicas answers
// ceil(threshold/N) of it, so that per-replica line still pages.
func ThresholdsFromEnv() Thresholds {
	oa := config.LoadOpsAlert()
	t := DefaultThresholds()
	if raw := oa.FiveXXPerMinuteRaw; raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			t.FiveXXPerMinute = n
		}
	}
	if raw := oa.ReplicasRaw; raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 1 {
			t.FiveXXPerMinute = (t.FiveXXPerMinute + n - 1) / n
		}
	}
	return t
}

// WebhookBacklogExceeded is the shared verdict: any unprocessed Stripe webhook
// older than the backlog window needs a person. The daily report asks the
// same question of its snapshot.
func (t Thresholds) WebhookBacklogExceeded(unprocessedOlderThanWindow int) bool {
	return unprocessedOlderThanWindow > 0
}
