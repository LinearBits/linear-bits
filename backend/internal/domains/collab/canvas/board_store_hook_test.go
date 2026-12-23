//go:build integration

package canvas

import "github.com/LinearBits/linear-bits/internal/platform/database"

// TestRepository opens the repository on the server's board store. Its wiring
// lives in internal/app, which imports this package, so the external test
// package fills it in before any test runs.
var TestRepository func(*database.DB) *Repository
