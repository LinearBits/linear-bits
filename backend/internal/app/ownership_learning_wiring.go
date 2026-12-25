package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The functions here give the learning domains their access to the tables other
// domains own. They are exported so those domains' database tests run against
// the same wiring as the server.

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
