//go:build integration

package reminders

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/app/mailrecipients"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

// testOwners are the server's owner ports. internal/app owns them and imports
// this package, so the external test package fills them in.
type testOwners struct {
	profiles ProfilePort
	auth     AuthPort
	learning LearningPort
}

var ownersOf func(db *database.DB) testOwners

func SetTestOwnership(ports func(db *database.DB) (ProfilePort, AuthPort, LearningPort)) {
	ownersOf = func(db *database.DB) testOwners {
		profiles, auth, learning := ports(db)
		return testOwners{profiles: profiles, auth: auth, learning: learning}
	}
}

func newOwnedReminderRepository(pool *pgxpool.Pool) *ReminderRepository {
	db := database.NewDB(pool)
	return NewReminderRepository(db, WithReminderProfilePort(ownersOf(db).profiles))
}

func newOwnedDigestStore(pool *pgxpool.Pool) *reviewDigestPostgresStore {
	db := database.NewDB(pool)
	owners := ownersOf(db)
	return &reviewDigestPostgresStore{
		pool: pool, profiles: owners.profiles, auth: owners.auth,
		catalog: content.NewRepository(db), learning: owners.learning,
	}
}

func newOwnedSummaryWorker(pool *pgxpool.Pool) *ProgressSummaryWorker {
	owners := ownersOf(database.NewDB(pool))
	return NewProgressSummaryWorker(pool, "https://learn.example.test",
		WithProgressSummaryPorts(owners.profiles, owners.auth, owners.learning))
}

func withTestRecipients() context.Context {
	return notificationemail.ContextWithRecipientPort(context.Background(), mailrecipients.Port{})
}
