//go:build integration

package content

import "github.com/LinearBits/linear-bits/internal/platform/database"

// TestRepository builds the repository on the server's owner ports. internal/app
// owns them and imports this package, so the external test package fills it in.
var TestRepository func(db *database.DB) *Repository
