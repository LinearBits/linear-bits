package app

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/safe"
)

var errDatabaseLifecycleUnavailable = errors.New("database lifecycle inspection unavailable")

type RequiredSeedReadiness struct {
	Name                 string `json:"name"`
	Status               string `json:"status"`
	RowCount             int64  `json:"rowCount"`
	Checksum             string `json:"checksum"`
	ExpectedChecksum     string `json:"expectedChecksum"`
	ChecksumCurrent      bool   `json:"checksumCurrent"`
	SourceDigest         string `json:"sourceDigest,omitempty"`
	ExpectedSourceDigest string `json:"expectedSourceDigest,omitempty"`
	Current              bool   `json:"current"`
}

type ReadinessLifecycle struct {
	BuildSHA                      string
	Migration                     database.MigrationStatus
	MigrationOK                   bool
	RequiredSeeds                 map[string]RequiredSeedReadiness
	SeedsOK                       bool
	FreePractice                  database.FreePracticeContractStatus
	FreePracticeReferenceRequired bool
	FreePracticeOK                bool
	ERPRequired                   bool
	ERPOK                         bool
	ERPHealthError                string
	Current                       bool
}

// ReleaseBuildSHA prefers Railway's per-deployment git SHA, falling back to
// CI/Docker build stamps (BUILD_SHA, SOURCE_VERSION, GIT_COMMIT_SHA) or
// "single-unit" when explicitly running as a self-contained single-unit bundle.
func ReleaseBuildSHA() string {
	if sha := config.LoadRelease().BuildSHA; sha != "" {
		return sha
	}
	if config.IsSingleUnit() {
		return "single-unit"
	}
	return "development"
}

func migrationReadinessCurrent(migrations database.MigrationStatus) bool {
	return migrations.AppliedVersion == migrations.LatestVersion &&
		migrations.DatabaseVersion == migrations.LatestVersion &&
		migrations.AppliedCount == migrations.TotalCount && migrations.ChecksumTracking &&
		len(migrations.Pending) == 0 && len(migrations.Drifted) == 0 && len(migrations.Unverified) == 0 &&
		len(migrations.Unexpected) == 0
}

func requiredSeedReadinessCurrent(name string, seed database.SeedState) bool {
	current := seed.Status == "applied" && seed.RowCount > 0 && seed.ChecksumCurrent
	if name == database.SeedMemoryRoomsName {
		current = current && seed.RowCount == database.MemoryRoomSpecCount &&
			seed.SourceDigest == database.MemoryRoomSeedSourceDigest
	}
	return current
}

func (s *Service) ReadinessLifecycle(ctx context.Context) (ReadinessLifecycle, error) {
	state := ReadinessLifecycle{BuildSHA: ReleaseBuildSHA()}
	if !s.Enabled() {
		if !config.IsDevelopment() || config.IsProduction() {
			return state, errDatabaseLifecycleUnavailable
		}
		state.MigrationOK = true
		state.SeedsOK = true
		state.FreePracticeOK = true
		state.ERPOK = true
		state.Current = true
		return state, nil
	}
	state.FreePracticeReferenceRequired = !s.allowCustomFreePractice
	state.ERPRequired = s.erpRequired
	state.ERPOK = true
	var (
		migrations   database.MigrationStatus
		seeds        map[string]database.SeedState
		freePractice database.FreePracticeContractStatus
		erpHealthErr error
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("readiness.migrations", func(gctx context.Context) error {
		var err error
		migrations, err = database.InspectMigrations(gctx, s.db.Pool())
		return err
	})
	g.Go("readiness.seeds", func(gctx context.Context) error {
		var err error
		seeds, err = s.db.InspectSeeds(gctx)
		return err
	})
	g.Go("readiness.free_practice", func(gctx context.Context) error {
		var err error
		freePractice, err = inspectFreePracticeContract(gctx, s.db.Pool())
		return err
	})
	if s.erpRequired && s.erp.Mounted() {
		g.Go("readiness.erp", func(gctx context.Context) error {
			erpHealthErr = s.erp.CheckHealth(gctx)
			return nil
		})
	}
	err := g.Wait()
	state.Migration = migrations
	state.MigrationOK = migrationReadinessCurrent(migrations)
	if err != nil {
		return state, err
	}
	if s.erpRequired {
		if !s.erp.Mounted() {
			state.ERPOK = false
			state.ERPHealthError = "erp subsystem not mounted"
		} else if erpHealthErr != nil {
			state.ERPOK = false
			state.ERPHealthError = erpHealthErr.Error()
		}
	}
	state.RequiredSeeds = make(map[string]RequiredSeedReadiness)
	state.SeedsOK = true
	for _, name := range database.RequiredLearnSeedNames() {
		seed := seeds[name]
		current := requiredSeedReadinessCurrent(name, seed)
		state.RequiredSeeds[name] = RequiredSeedReadiness{
			Name: name, Status: seed.Status, RowCount: seed.RowCount,
			Checksum: seed.Checksum, ExpectedChecksum: seed.ExpectedChecksum,
			ChecksumCurrent: seed.ChecksumCurrent, SourceDigest: seed.SourceDigest,
			ExpectedSourceDigest: seed.ExpectedSourceDigest, Current: current,
		}
		state.SeedsOK = state.SeedsOK && current
	}
	state.FreePractice = freePractice
	state.FreePracticeOK = !state.FreePracticeReferenceRequired || state.FreePractice.Current
	buildOK := state.BuildSHA != "development" || !config.IsProduction()
	state.Current = deployReadinessCurrent(
		buildOK,
		state.MigrationOK,
		state.SeedsOK,
		state.FreePracticeOK,
		state.ERPOK,
	)
	return state, nil
}

func deployReadinessCurrent(buildOK, migrationOK, seedsOK, freePracticeOK, erpOK bool) bool {
	return buildOK && migrationOK && seedsOK && freePracticeOK && erpOK
}

// inspectFreePracticeContract composes the free-practice launch contract from
// each owning domain's read helper so no cross-owner SQL lives in
// platform/database or app.
func inspectFreePracticeContract(ctx context.Context, pool *pgxpool.Pool) (database.FreePracticeContractStatus, error) {
	var status database.FreePracticeContractStatus
	var err error
	if status.TemplatePublished, err = prep.FreePracticeTemplatePublished(ctx, pool); err != nil {
		return status, err
	}
	if status.ConfigCurrent, err = auth.FreePracticeConfigCurrent(ctx, pool, database.CanonicalFreePracticeGuestTasteCount); err != nil {
		return status, err
	}
	if status.ItemCount, status.UniqueCount, status.ItemIDs, err = prep.FreePracticeTemplateItems(ctx, pool); err != nil {
		return status, err
	}
	if status.PublishedCount, status.CourseIDs, err = content.FreePracticePublishedCatalog(ctx, pool, status.ItemIDs); err != nil {
		return status, err
	}
	return database.EvaluateFreePracticeContract(status), nil
}

// appSeedProbes supplies owning-domain table-count and live inventory callbacks
// to platform/database so boot seeding and /readyz stay free of cross-owner SQL.
func appSeedProbes() database.SeedProbes {
	var countJobtrace database.SeedRowCountProbe
	if jobcontract.HasCompanyCountProbe() {
		countJobtrace = jobcontract.CountJobtraceCompanies
	}
	return database.SeedProbes{
		CountAchievements:      learning.CountAchievements,
		CountCourses:           content.CountCourses,
		CountPatternCards:      content.CountPatternCards,
		CountMemoryRoomSpecs:   content.CountMemoryRoomSpecs,
		CountJobtraceCompanies: countJobtrace,
		InspectInventory: func(ctx context.Context, pool *pgxpool.Pool) (database.SeedInventory, error) {
			var inv database.SeedInventory
			var err error
			inv.AchievementsRows, inv.MemoryRoomAssets, err = learning.SeedInventoryStats(ctx, pool)
			if err != nil {
				return inv, err
			}
			inv.ContentRows, inv.EnrichmentRows, inv.MemoryRoomRows, inv.MemoryRoomDigests, inv.MemoryRoomDigest, err = content.SeedInventoryStats(ctx, pool)
			return inv, err
		},
	}
}
