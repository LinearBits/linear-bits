package credential_test

import (
	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func init() {
	credential.TestRepository = func(db *database.DB) *credential.Repository {
		return credential.NewRepository(db, app.CredentialOwnership(
			db, content.NewRepository(db), app.NewLearningRepository(db), profile.NewRepository(db, nil))...)
	}
}
