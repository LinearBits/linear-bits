//go:build !no_learn

package app

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	contentsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/content/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	learningsqlc "github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
)

func validateEmbeddedCatalogs() error {
	checks := []struct {
		name     string
		validate func() error
	}{
		{name: "browse taxonomy", validate: content.ValidateEmbeddedBrowseTaxonomy},
		{name: "memory room book", validate: learning.ValidateMemoryRoomBook},
		{name: "scene book", validate: learning.ValidateSceneBook},
		{name: "tech skills", validate: techskills.ValidateEmbeddedCatalog},
		{name: "account-data privacy plan", validate: func() error { _, err := newPrivacyRegistry(); return err }},
	}
	for _, check := range checks {
		if err := check.validate(); err != nil {
			return fmt.Errorf("embedded %s: %w", check.name, err)
		}
	}
	return nil
}

func logUnavailableOptionalCatalogs(logger *slog.Logger) {
	if err := learning.ValidateRecallDojoCatalog(); err != nil {
		logger.Error("app: Recall Dojo is unavailable until its embedded catalog is fixed", "error", err)
	}
}

func validateCredentialSigningSecret(cfg config.Config) error {
	if !credential.SigningConfigured() {
		if cfg.Env.Production {
			return fmt.Errorf("CREDENTIAL_SIGNING_KEY required in production")
		}
		slog.Warn("app: CREDENTIAL_SIGNING_KEY unset or invalid — proof-of-mastery credential issuance disabled (public verify still works)")
	}
	return nil
}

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

func requiredReadinessSeedNames() []string {
	return database.RequiredLearnSeedNames()
}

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

type learningMailAdapter struct{ svc *mail.Service }

func (a learningMailAdapter) Available() bool { return a.svc != nil && a.svc.Available() }

func (a learningMailAdapter) SendNotification(ctx context.Context, to string, data learning.WalletMail) error {
	if a.svc == nil {
		return nil
	}
	actionURL, actionText := data.ActionURL, data.ActionText
	// learning has no app-URL config of its own; fall back to the same base the
	// welcome mail uses, so the notice still links somewhere useful even if the
	// caller left it blank.
	if actionURL == "" {
		if base := strings.TrimRight(a.svc.AppBaseURL(), "/"); base != "" {
			actionURL, actionText = base+mail.WithCampaign("/pricing", mail.EmailDripCampaign), "See Pro"
		}
	}
	return a.svc.SendNotification(ctx, to, mail.NotificationData{
		Label:          "Learn",
		Title:          data.Title,
		Message:        data.Message,
		ActionURL:      actionURL,
		ActionText:     actionText,
		UnsubscribeURL: data.UnsubscribeURL,
	})
}

// incidentAnswerAccess opens every Tech Prep incident answer to company_loops
// holders, the same rule the timed and incident drill routes apply.
func incidentAnswerAccess(engine *entitlement.Engine) techskills.IncidentAccess {
	return func(ctx context.Context, p *identitykit.Profile) bool {
		if p == nil || p.IsAnonymous {
			return false
		}
		code, _ := entitlement.Require(ctx, engine, entitlementkit.ResolveOptions{
			ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
			CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
		}, entitlementkit.FlagCompanyLoops)
		return code == 0
	}
}

// mlAnomalySource narrows learning's anomaly scanner to the opsalert worker's
// AnomalySource, so neither package imports the other.
type mlAnomalySource struct{ scanner *learning.MLAnomalyScanner }

func (s mlAnomalySource) ScanDay(ctx context.Context, day time.Time) (opsalert.AnomalyScan, error) {
	scan, err := s.scanner.ScanDay(ctx, day)
	if err != nil {
		return opsalert.AnomalyScan{}, err
	}
	out := opsalert.AnomalyScan{Scored: scan.Scored, Failed: scan.Failed}
	for _, f := range scan.Findings {
		out.Findings = append(out.Findings, opsalert.MetricAnomaly{
			Metric: f.Metric, Day: f.Day, Value: f.Value, Expected: f.Expected, Z: f.Z, Direction: f.Direction,
		})
	}
	return out, nil
}

type learningValueSummaryAdapter struct {
	repo *learning.Repository
}

func (a learningValueSummaryAdapter) QueryBillingValueMetrics(ctx context.Context, profileID string) (billing.BillingValueMetrics, error) {
	if a.repo == nil {
		return billing.BillingValueMetrics{}, nil
	}
	v, err := a.repo.ValueProgress(ctx, profileID)
	if err != nil {
		return billing.BillingValueMetrics{}, err
	}
	return billing.BillingValueMetrics{
		SolvedProblems:      v.Solved,
		MasteredProblems:    v.Mastered,
		BestStreakDays:      v.BestStreakDays,
		DueReviews:          v.DueReviews,
		ActiveDays30:        v.ActiveDays30,
		MistakeJournalCount: v.OpenMistakes,
	}, nil
}

type courseProgressMigratorAdapter struct{}

func (courseProgressMigratorAdapter) MoveCourseProgressTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current, draftPrevious, draftCurrent []string,
	sourceCourseID, targetCourseID string,
) error {
	return learning.MoveCourseProgressTx(ctx, tx, previous, current, draftPrevious, draftCurrent, sourceCourseID, targetCourseID)
}

func (courseProgressMigratorAdapter) RenameCourseItemsTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current, draftPrevious, draftCurrent []string,
	courseID string,
) error {
	return learning.RenameCourseItemsTx(ctx, tx, previous, current, draftPrevious, draftCurrent, courseID)
}

func newWiredSearchRepository(db *database.DB, prepRepo *prep.Repository, gamesRepo *games.Repository) *search.Repository {
	opts := []search.RepositoryOption{
		search.WithOwnerSearchers(newSearchOwnerSearchers(db)),
	}
	if prepRepo != nil {
		opts = append(opts, search.WithPlanSearcher(func(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]search.Hit, error) {
			rows, err := prepRepo.SearchPrepPlans(ctx, ownerID, query, likePattern, limit, titlesOnly)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{
					Kind: h.Kind, Category: h.Category, ID: h.ID,
					Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score,
				}
			}
			return out, nil
		}))
	}
	if gamesRepo != nil {
		opts = append(opts, search.WithGameSearcher(func(ctx context.Context, query string, limit int) ([]search.Hit, error) {
			rows, err := gamesRepo.SearchGames(ctx, query, limit)
			if err != nil {
				return nil, err
			}
			out := make([]search.Hit, len(rows))
			for i, h := range rows {
				out[i] = search.Hit{
					Kind: h.Kind, Category: h.Category, ID: h.ID,
					Title: h.Title, Subtitle: h.Subtitle, URL: h.URL, Score: h.Score,
				}
			}
			return out, nil
		}))
	}
	return search.NewRepository(db, opts...)
}

func ContentOwnership() []content.RepositoryOption {
	return []content.RepositoryOption{
		content.WithCourseProgressMigrator(courseProgressMigratorAdapter{}),
		content.WithLearnerProgressChecker(learning.ItemHasLearnerRowsTx),
		content.WithPaywallWriter(contentPaywallWriterAdapter{}),
	}
}

func GamesOwnership(profiles *profile.Repository, learningRepo *learning.Repository) []games.RepositoryOption {
	return []games.RepositoryOption{
		games.WithProfileLookup(gamesProfileAdapter{profiles: profiles}),
		games.WithAchievementStore(learningRepo),
		games.WithDojoProgressStore(learningRepo),
		games.WithLearnerScoreStore(gamesLearningAdapter{learning: learningRepo}),
	}
}

func DripOwnership(db *database.DB, profiles *profile.Repository) []learndrip.WorkerOption {
	return []learndrip.WorkerOption{
		learndrip.WithOwnershipPorts(
			learndripProfileAdapter{repo: profiles, db: db},
			learndripAuthAdapter{db: db},
			learndripLearningAdapter{db: db},
		),
		learndrip.WithBillingPorts(
			learndripBillingAdapter{db: db},
			learndripEntitlementAdapter{db: db},
		),
	}
}

func ReminderOwnership(db *database.DB, profiles *profile.Repository) (reminders.ProfilePort, reminders.AuthPort, reminders.LearningPort) {
	return remindersProfileAdapter{repo: profiles, db: db}, remindersAuthAdapter{db: db}, remindersLearningAdapter{db: db}
}

// NewPrepRepository returns a prep repository that resolves template items
// from the catalog.
func NewPrepRepository(db *database.DB) *prep.Repository {
	return prep.NewRepository(db, prep.WithTemplateItemResolver(prepTemplateItemAdapter{content: content.NewRepository(db)}))
}

type prepTemplateItemAdapter struct{ content *content.Repository }

func (a prepTemplateItemAdapter) ResolvePlanTemplateItemMeta(ctx context.Context, itemIDs []string) (map[string]prep.TemplateItemMeta, error) {
	resolved, err := a.content.ResolvePlanTemplateItemMeta(ctx, itemIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]prep.TemplateItemMeta, len(resolved))
	for id, meta := range resolved {
		out[id] = prep.TemplateItemMeta{
			ID:               meta.ID,
			Kind:             meta.Kind,
			Difficulty:       meta.Difficulty,
			EstimatedMinutes: meta.EstimatedMinutes,
			Resolved:         meta.Resolved,
		}
	}
	return out, nil
}

type gamesLearningAdapter struct{ learning *learning.Repository }

func (a gamesLearningAdapter) GlobalLearnerScores(ctx context.Context, limit int) ([]games.LeaderboardScore, error) {
	rows, err := a.learning.GlobalLearnerScores(ctx, limit)
	if err != nil {
		return nil, err
	}
	out := make([]games.LeaderboardScore, len(rows))
	for i, row := range rows {
		out[i] = games.LeaderboardScore{
			ProfileID: row.ProfileID,
			XP:        row.XP,
			Level:     row.Level,
		}
	}
	return out, nil
}

type gamesProfileAdapter struct{ profiles *profile.Repository }

func (a gamesProfileAdapter) ProfileAnonymousStatus(ctx context.Context, id string) (bool, bool, error) {
	return a.profiles.ProfileAnonymousStatus(ctx, id)
}

func (a gamesProfileAdapter) LeaderboardProfilesByIDs(ctx context.Context, ids []string) (map[string]games.LeaderboardProfile, error) {
	rows, err := a.profiles.LeaderboardProfilesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make(map[string]games.LeaderboardProfile, len(rows))
	for id, row := range rows {
		out[id] = games.LeaderboardProfile{
			ID:          row.ID,
			DisplayName: row.DisplayName,
			AvatarSeed:  row.AvatarSeed,
			Level:       row.Level,
			XP:          row.XP,
		}
	}
	return out, nil
}

type generatorCatalogAdapter struct {
	content  *content.Repository
	learning *learning.Repository
}

func (a generatorCatalogAdapter) ListSessionCandidateItems(ctx context.Context, courseIDs []string) ([]contentsqlc.ListSessionCandidateItemsRow, error) {
	return a.content.ListSessionCandidateItems(ctx, courseIDs)
}

func (a generatorCatalogAdapter) ListSessionProblemProgress(ctx context.Context, profileID pgtype.UUID) ([]learningsqlc.ListSessionProblemProgressRow, error) {
	return a.learning.ListSessionProblemProgress(ctx, profileID)
}
