package database

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPoolBoundsParallelSharedMemoryAndPreservesExplicitOverride(t *testing.T) {
	for _, tc := range []struct{ query, want string }{{"", "0"}, {"?max_parallel_workers_per_gather=2", "2"}} {
		cfg, err := pgxpool.ParseConfig("postgres://localhost/test" + tc.query)
		if err != nil {
			t.Fatal(err)
		}
		applyPoolConfig(cfg, config.Database{})
		if got := cfg.ConnConfig.RuntimeParams["max_parallel_workers_per_gather"]; got != tc.want {
			t.Fatalf("parallel workers = %q, want %q", got, tc.want)
		}
	}
}

func TestPoolPinsUTCUnlessTheURLNamesAZone(t *testing.T) {
	for _, tc := range []struct{ query, key, want string }{
		{"", "timezone", "UTC"},
		{"?timezone=Africa/Cairo", "timezone", "Africa/Cairo"},
		{"?TimeZone=Africa/Cairo", "TimeZone", "Africa/Cairo"},
	} {
		cfg, err := pgxpool.ParseConfig("postgres://localhost/test" + tc.query)
		if err != nil {
			t.Fatal(err)
		}
		applyPoolConfig(cfg, config.Database{})
		if got := cfg.ConnConfig.RuntimeParams[tc.key]; got != tc.want {
			t.Fatalf("%s: %s = %q, want %q", tc.query, tc.key, got, tc.want)
		}
		if tc.key != "timezone" && cfg.ConnConfig.RuntimeParams["timezone"] != "" {
			t.Fatalf("%s: added a second timezone parameter", tc.query)
		}
	}
}

// Pad's connections carry the system tenant and the Pad session marker that
// public.pad_platform_session() requires; ERP requests clear the marker.
func TestPoolMarksPadSessions(t *testing.T) {
	cfg, err := pgxpool.ParseConfig("postgres://localhost/test")
	if err != nil {
		t.Fatal(err)
	}
	applyPoolConfig(cfg, config.Database{})
	if got := cfg.ConnConfig.RuntimeParams["app.tenant_id"]; got != SystemTenantID {
		t.Fatalf("app.tenant_id = %q, want the system tenant", got)
	}
	if got := cfg.ConnConfig.RuntimeParams[PadSessionParam]; got != "on" {
		t.Fatalf("%s = %q, want on", PadSessionParam, got)
	}
}
