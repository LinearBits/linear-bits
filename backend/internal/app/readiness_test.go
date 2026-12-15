package app

import (
	"bytes"
	"context"
	"log/slog"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestReadinessLifecycleRequiresDatabaseOutsideExplicitDevelopment(t *testing.T) {
	var service *Service

	t.Run("production", func(t *testing.T) {
		t.Setenv("APP_ENV", "production")
		state, err := service.ReadinessLifecycle(context.Background())
		if err == nil || state.Current {
			t.Fatalf("missing database lifecycle returned state=%+v err=%v", state, err)
		}
		if err := service.PingDatabase(context.Background()); err == nil {
			t.Fatal("missing production database ping reported success")
		}
	})

	t.Run("unclassified runtime", func(t *testing.T) {
		for _, name := range []string{"APP_ENV", "GO_ENV", "ENVIRONMENT", "RAILWAY_ENVIRONMENT_ID"} {
			t.Setenv(name, "")
		}
		state, err := service.ReadinessLifecycle(context.Background())
		if err == nil || state.Current {
			t.Fatalf("unclassified runtime bypassed database lifecycle: state=%+v err=%v", state, err)
		}
	})

	t.Run("railway cannot be downgraded to development", func(t *testing.T) {
		t.Setenv("APP_ENV", "development")
		t.Setenv("RAILWAY_ENVIRONMENT_ID", "production-environment")
		state, err := service.ReadinessLifecycle(context.Background())
		if err == nil || state.Current {
			t.Fatalf("Railway runtime bypassed database lifecycle: state=%+v err=%v", state, err)
		}
	})

	t.Run("explicit development", func(t *testing.T) {
		t.Setenv("APP_ENV", "development")
		t.Setenv("GO_ENV", "")
		t.Setenv("ENVIRONMENT", "")
		t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
		state, err := service.ReadinessLifecycle(context.Background())
		if err != nil || !state.Current {
			t.Fatalf("explicit development without database state=%+v err=%v", state, err)
		}
		if err := service.PingDatabase(context.Background()); err != nil {
			t.Fatalf("explicit development database ping: %v", err)
		}
	})
}

func TestEmbeddedCatalogsAreDeployable(t *testing.T) {
	if err := validateEmbeddedCatalogs(); err != nil {
		t.Fatal(err)
	}
}

// Recall Dojo's catalog is checked at boot but, unlike the shared catalogs
// above, only logged: a bad embed disables that one feature, not the API.
func TestOptionalEmbeddedCatalogsAreHealthyAndQuiet(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	logUnavailableOptionalCatalogs()
	if logs.Len() != 0 {
		t.Fatalf("the shipped optional catalogs logged: %s", logs.String())
	}
}

func TestMigrationReadinessRequiresExactCandidateLifecycle(t *testing.T) {
	current := database.MigrationStatus{
		AppliedVersion: "194_contract", DatabaseVersion: "194_contract", LatestVersion: "194_contract",
		AppliedCount: 194, TotalCount: 194, ChecksumTracking: true,
	}
	if !migrationReadinessCurrent(current) {
		t.Fatal("exact migration lifecycle must be ready")
	}
	withRetiredHistory := current
	withRetiredHistory.Retired = []string{"038_trading_schema"}
	if !migrationReadinessCurrent(withRetiredHistory) {
		t.Fatal("explicitly retired migration history must remain ready")
	}
	for name, mutate := range map[string]func(*database.MigrationStatus){
		"pending":    func(s *database.MigrationStatus) { s.Pending = []string{"194_contract"} },
		"drifted":    func(s *database.MigrationStatus) { s.Drifted = []string{"100_old"} },
		"unverified": func(s *database.MigrationStatus) { s.Unverified = []string{"100_old"} },
		"unexpected": func(s *database.MigrationStatus) { s.Unexpected = []string{"195_future"} },
		"stale max":  func(s *database.MigrationStatus) { s.DatabaseVersion = "193_old" },
	} {
		t.Run(name, func(t *testing.T) {
			stale := current
			mutate(&stale)
			if migrationReadinessCurrent(stale) {
				t.Fatalf("stale migration lifecycle accepted: %+v", stale)
			}
		})
	}
}

func TestRequiredSeedReadinessChecksMemoryRoomInventoryAndDigest(t *testing.T) {
	room := database.SeedState{
		Status: "applied", RowCount: database.MemoryRoomSpecCount, ChecksumCurrent: true,
		SourceDigest: database.MemoryRoomSeedSourceDigest,
	}
	if !requiredSeedReadinessCurrent(database.SeedMemoryRoomsName, room) {
		t.Fatal("canonical Memory Room seed must be ready")
	}
	room.RowCount--
	if requiredSeedReadinessCurrent(database.SeedMemoryRoomsName, room) {
		t.Fatal("stale Memory Room inventory must not be ready")
	}
	room.RowCount = database.MemoryRoomSpecCount
	room.SourceDigest = "stale"
	if requiredSeedReadinessCurrent(database.SeedMemoryRoomsName, room) {
		t.Fatal("stale Memory Room digest must not be ready")
	}
	if requiredSeedReadinessCurrent(database.SeedContentName, database.SeedState{
		Status: "applied", RowCount: 1, ChecksumCurrent: false,
	}) {
		t.Fatal("stale seed checksum must not be ready")
	}
}

func TestDeployReadinessRequiresFreePracticeContract(t *testing.T) {
	if !deployReadinessCurrent(true, true, true, true, true) {
		t.Fatal("fully healthy service must be deploy-ready")
	}
	if deployReadinessCurrent(false, true, true, true, true) {
		t.Fatal("stale build SHA must block deploy readiness")
	}
	if deployReadinessCurrent(true, false, true, true, true) {
		t.Fatal("pending/drifted migrations must block deploy readiness")
	}
	if deployReadinessCurrent(true, true, false, true, true) {
		t.Fatal("stale required seeds must block deploy readiness")
	}
	if deployReadinessCurrent(true, true, true, false, true) {
		t.Fatal("stale free-practice catalog must block deploy readiness")
	}
	if deployReadinessCurrent(true, true, true, true, false) {
		t.Fatal("unhealthy required ERP subsystem must block deploy readiness")
	}
}

func TestReleaseBuildSHAPreference(t *testing.T) {
	t.Setenv("BUILD_SHA", "pad-build")
	t.Setenv("RAILWAY_GIT_COMMIT_SHA", "railway-build")
	t.Setenv("SOURCE_VERSION", "source-build")
	if got := ReleaseBuildSHA(); got != "railway-build" {
		t.Fatalf("build SHA=%q", got)
	}
	t.Setenv("RAILWAY_GIT_COMMIT_SHA", "")
	if got := ReleaseBuildSHA(); got != "pad-build" {
		t.Fatalf("CLI upload build SHA=%q", got)
	}
}
