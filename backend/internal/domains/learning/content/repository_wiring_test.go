//go:build integration

package content_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	content.TestRepository = func(db *database.DB) *content.Repository {
		return content.NewRepository(db, app.ContentOwnership()...)
	}
}
