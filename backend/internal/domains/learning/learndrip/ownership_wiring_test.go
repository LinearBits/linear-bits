//go:build integration

package learndrip_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learndrip"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	learndrip.TestOwnership = func(db *database.DB) []learndrip.WorkerOption {
		return app.DripOwnership(db, profile.NewRepository(db, nil))
	}
}
