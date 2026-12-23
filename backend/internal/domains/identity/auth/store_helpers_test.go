//go:build integration

package auth

import (
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// testAccounts pairs the profile repository with the credential store, the
// way auth.NewAccounts does for the server.
type testAccounts struct {
	*profile.Repository
	*CredentialStore
}

func newTestAccounts(db *database.DB) *testAccounts {
	repo := profile.NewRepository(db, nil)
	return &testAccounts{Repository: repo, CredentialStore: NewCredentialStore(db, repo, WithProfileAuthPort(testProfileAuth))}
}
