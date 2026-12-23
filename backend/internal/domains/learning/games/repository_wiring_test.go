//go:build integration

package games_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	games.TestRepository = func(db *database.DB) *games.Repository {
		return games.NewRepository(db, app.GamesOwnership(profile.NewRepository(db, nil), app.NewLearningRepository(db))...)
	}
}
