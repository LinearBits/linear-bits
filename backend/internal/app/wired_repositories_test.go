//go:build integration && jobs_embedded && !no_jobs && !no_learn

package app

import (
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/games"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/prep"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// wiredRepositories holds the repositories Open shares between products, with
// the same ports.
type wiredRepositories struct {
	profiles    *profile.Repository
	learning    *learning.Repository
	credentials *credential.Repository
	search      *search.Repository
}

func newWiredRepositories(db *database.DB) wiredRepositories {
	contentRepo := content.NewRepository(db)
	profiles := profile.NewRepository(db, nil, profileRepositoryOptions(db, nil)...)
	learningRepo := learning.NewRepository(db, learningOwnershipOptions(db, contentRepo, profiles)...)
	return wiredRepositories{
		profiles:    profiles,
		learning:    learningRepo,
		credentials: credential.NewRepository(db, CredentialOwnership(db, contentRepo, learningRepo, profiles)...),
		search:      newWiredSearchRepository(db, prep.NewRepository(db), games.NewRepository(db)),
	}
}

func (r wiredRepositories) jobsDeps(db *database.DB, auth jobcontract.Authenticator) jobcontract.Deps {
	return jobcontract.Deps{
		Pool:             db.Pool(),
		Auth:             auth,
		Profiles:         newJobsProfileStoreAdapter(r.profiles),
		ProfileLookup:    newJobsProfileLookupAdapter(r.profiles),
		UserFiles:        newJobsUserFileStoreAdapter(r.profiles),
		LearningEvidence: newJobsLearningEvidenceAdapter(r.learning, r.learning, r.credentials),
	}
}
