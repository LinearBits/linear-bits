//go:build integration

package orbit_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/orbit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	orbit.TestRepository = func(db *database.DB) *orbit.Repository {
		return orbit.NewRepository(db, app.OrbitOwnership(db, content.NewRepository(db), profile.NewRepository(db, nil))...)
	}
}
