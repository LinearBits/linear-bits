package admin

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// analyticsMetricsTTL is how long the dashboard's acquisition and wallet cards
// are served from memory. The dashboard polls /api/admin/metrics every 30
// seconds and both cards scan whole append-only tables (every recall attempt,
// every ledger row), so a TTL shorter than the poll would never be hit by a
// single open tab. Retention cohorts and the period's wallet funnel do not move
// meaningfully in two minutes; the cost is that a card can trail the database
// by that long, and several open tabs now share one scan.
const analyticsMetricsTTL = 2 * time.Minute

// metricsCache memoizes one expensive dashboard aggregate. Callers share one
// in-flight scan via singleflight without holding mu across database queries,
// and failed loads are never cached.
type metricsCache[T any] struct {
	mu     sync.Mutex
	key    string
	value  T
	at     time.Time
	ok     bool
	gen    uint64
	flight singleflight.Group
}

func (c *metricsCache[T]) get(key string, ttl time.Duration, load func() (T, error)) (T, error) {
	c.mu.Lock()
	if c.ok && c.key == key && time.Since(c.at) < ttl {
		val := c.value
		c.mu.Unlock()
		return val, nil
	}
	gen := c.gen
	c.mu.Unlock()

	flightKey := strconv.FormatUint(gen, 10) + "\x00" + key
	ran := false
	raw, err, _ := c.flight.Do(flightKey, func() (any, error) {
		ran = true
		c.mu.Lock()
		if c.ok && c.key == key && time.Since(c.at) < ttl {
			val := c.value
			c.mu.Unlock()
			return val, nil
		}
		c.mu.Unlock()

		value, loadErr := load()
		if loadErr != nil {
			return value, loadErr
		}
		c.mu.Lock()
		if c.gen == gen {
			c.key, c.value, c.at, c.ok = key, value, time.Now(), true
		}
		c.mu.Unlock()
		return value, nil
	})
	if err != nil && !ran && (errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded)) {
		// The shared load ran on another caller's request context, and that
		// request going away must not fail this one: load again on ours.
		return load()
	}
	if err != nil {
		var zero T
		return zero, err
	}
	return raw.(T), nil
}

// reset exists for tests that need a cold read.
func (c *metricsCache[T]) reset() {
	c.mu.Lock()
	c.gen++
	c.ok = false
	c.mu.Unlock()
}

type dashboardExtraCaches struct {
	signupSeries       metricsCache[[]map[string]any]
	migrationStatus    metricsCache[database.MigrationStatus]
	seedStates         metricsCache[map[string]database.SeedState]
	integrationLoad    singleflight.Group
	integrationMu      sync.RWMutex
	integrationRows    map[string]analyticsIntegrationConfig
	integrationExpires time.Time
}

var (
	acquisitionMetricsCache metricsCache[acquisitionMetrics]
	walletMetricsCache      metricsCache[walletMetrics]
	runQuotaMetricsCache    metricsCache[runQuotaMetrics]
	funnelMetricsCache      metricsCache[funnelMetrics]
)

// resetAnalyticsMetricsCaches exists for tests that need a cold read.
func resetAnalyticsMetricsCaches() {
	acquisitionMetricsCache.reset()
	walletMetricsCache.reset()
	runQuotaMetricsCache.reset()
	funnelMetricsCache.reset()
}
