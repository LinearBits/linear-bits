//go:build integration

package reminders_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/reminders"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	reminders.SetTestOwnership(func(db *database.DB) (reminders.ProfilePort, reminders.AuthPort, reminders.LearningPort) {
		return app.ReminderOwnership(db, profile.NewRepository(db, nil))
	})
}
