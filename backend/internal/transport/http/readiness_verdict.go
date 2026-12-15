package server

import (
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// readinessVerdict names why /readyz answers 503. The public body is only
// {status, ok}, so without this a failed Railway health check shows nothing
// but "status=503" in the deploy log — a database migrated past this image,
// for example, looked identical to an unreachable database.
func readinessVerdict(lifecycle app.ReadinessLifecycle, err error) string {
	if err != nil {
		return "database lifecycle inspection failed: " + err.Error()
	}
	if lifecycle.Current {
		return "ready"
	}
	var reasons []string
	if lifecycle.BuildSHA == "development" && config.IsProduction() {
		reasons = append(reasons, "no build SHA in production")
	}
	if !lifecycle.MigrationOK {
		m := lifecycle.Migration
		var reason strings.Builder
		fmt.Fprintf(&reason, "migrations not current (image %s, applied %s, database %s, %d/%d applied",
			m.LatestVersion, m.AppliedVersion, m.DatabaseVersion, m.AppliedCount, m.TotalCount)
		if !m.ChecksumTracking {
			reason.WriteString(", checksum tracking off")
		}
		for _, list := range []struct {
			name string
			ids  []string
		}{{"pending", m.Pending}, {"drifted", m.Drifted}, {"unverified", m.Unverified}, {"unknown to this image", m.Unexpected}} {
			if len(list.ids) > 0 {
				fmt.Fprintf(&reason, ", %s: %s", list.name, strings.Join(list.ids, " "))
			}
		}
		reason.WriteByte(')')
		reasons = append(reasons, reason.String())
	}
	if !lifecycle.SeedsOK {
		var stale []string
		for name, seed := range lifecycle.RequiredSeeds {
			if !seed.Current {
				stale = append(stale, name)
			}
		}
		sort.Strings(stale)
		reasons = append(reasons, "required seeds not current: "+strings.Join(stale, " "))
	}
	if !lifecycle.FreePracticeOK {
		reasons = append(reasons, "free-practice contract not current")
	}
	if lifecycle.ERPRequired && !lifecycle.ERPOK {
		if lifecycle.ERPHealthError != "" {
			reasons = append(reasons, "erp subsystem unhealthy: "+lifecycle.ERPHealthError)
		} else {
			reasons = append(reasons, "erp subsystem not ready")
		}
	}
	if len(reasons) == 0 {
		reasons = append(reasons, "lifecycle not current")
	}
	return strings.Join(reasons, "; ")
}

// readinessVerdictLog logs a verdict only when it changes, so a health check
// polling every few seconds does not flood the log with the same line.
type readinessVerdictLog struct {
	mu   sync.Mutex
	last string
}

// record reports whether it wrote a line.
func (l *readinessVerdictLog) record(verdict string) bool {
	l.mu.Lock()
	changed := verdict != l.last
	previous := l.last
	l.last = verdict
	l.mu.Unlock()
	switch {
	case !changed:
		return false
	case verdict == "ready":
		if previous == "" {
			return false // a healthy boot is not news
		}
		slog.Info("readyz: ready")
	default:
		slog.Warn("readyz: not ready", "reason", verdict)
	}
	return true
}
