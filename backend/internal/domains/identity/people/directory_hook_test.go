//go:build integration

package people

import "github.com/LinearBits/linear-bits/internal/platform/database"

// TestDirectory builds the server's profile directory. internal/app owns it
// and imports this package, so the external test package fills it in.
var TestDirectory func(db *database.DB) ProfileDirectoryPort
